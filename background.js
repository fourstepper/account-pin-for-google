import { DEFAULT_SETTINGS, toDnrRules } from "./services.js";
import { accountIndex, parseListAccounts } from "./accounts.js";

// A real response is well under 1 KB per account.
const MAX_RESPONSE_LENGTH = 64 * 1024;

// A failed update leaves the previous rules active, so the error is stored for
// the options page instead of failing silently.
async function applyRules() {
  const { settings = DEFAULT_SETTINGS } = await chrome.storage.sync.get("settings");
  const { accounts = [] } = await chrome.storage.local.get("accounts");
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  try {
    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: existing.map((r) => r.id),
      addRules: toDnrRules(settings, accountIndex(accounts)),
    });
  } catch (e) {
    await chrome.storage.local.set({ rulesError: e.message });
    throw e;
  }
  await chrome.storage.local.set({ rulesError: null });
}

// Dynamic rules persist across restarts, but rebuild them on every wake-up
// anyway so they never drift from what's in storage. Serialized because two
// overlapping get/update pairs would collide on rule ids.
let syncing = Promise.resolve();
function syncRules() {
  syncing = syncing.catch(() => {}).then(applyRules);
  return syncing;
}

// Account order lives in this browser's cookies, so it goes to storage.local,
// not sync. On failure the last known order stays in place, and
// accountsReadAt keeps saying how old it is. Only the parsed fields are
// stored: the raw response also holds names and Gaia IDs.
async function storeAccounts({ text, error }) {
  const now = Date.now();
  const checked = { accountsCheckedAt: now, accountsStale: false };
  const hasText = typeof text === "string" && text.trim() !== "";
  let accounts;
  try {
    if (error) throw new Error(error);
    if (typeof text !== "string" || text.length > MAX_RESPONSE_LENGTH) throw new Error("missing or oversized response");
    if (!hasText) throw new Error("ListAccounts returned an empty response");
    accounts = parseListAccounts(text);
  } catch (e) {
    const accountsError = hasText
      ? `Unexpected ListAccounts response (${e.message}). Refresh shows the raw response.`
      : e.message;
    await chrome.storage.local.set({ ...checked, accountsError });
    throw new Error(accountsError);
  }
  await chrome.storage.local.set({ ...checked, accounts, accountsReadAt: now, accountsError: null });
  await syncRules();
  return accounts;
}

// The background can't fetch ListAccounts itself (see content.js), so it asks
// the content script in any open Google tab. Without one, the list is marked
// stale and the next Google page load refreshes it.
async function listAccountsFromTab() {
  for (const tab of await chrome.tabs.query({ url: "https://*.google.com/*" })) {
    let result;
    try {
      result = await chrome.tabs.sendMessage(tab.id, "listAccounts");
    } catch {
      continue; // tab opened before the extension loaded, or discarded
    }
    if (result) return result;
  }
  await chrome.storage.local.set({ accountsStale: true });
  throw new Error("No open Google tab to read accounts from. Open or reload any google.com page.");
}

function refreshQuietly() {
  listAccountsFromTab()
    .then(storeAccounts)
    .catch((e) => console.warn("account refresh failed:", e.message));
}

chrome.runtime.onInstalled.addListener(() => {
  // An update may change parsing, so the next Google page load re-reads the
  // list even when the refresh below finds no tab to ask. Versions up to 0.4.1
  // stored the raw response, and part of it in the error; drop both.
  chrome.storage.local.set({ accountsStale: true });
  chrome.storage.local.remove(["accountsRaw", "accountsError"]);
  syncRules();
  refreshQuietly();
});
chrome.runtime.onStartup.addListener(() => {
  syncRules();
  refreshQuietly();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "sync" && changes.settings) syncRules();
});

// Signing in or out of an account rewrites the LSID cookies on
// accounts.google.com. Mark the list stale right away (the worker may be
// suspended before the timer fires), then refresh, debounced because one
// sign-in touches several cookies.
let refreshTimer;
chrome.cookies.onChanged.addListener(({ cookie }) => {
  if (cookie.domain !== "accounts.google.com" || !cookie.name.endsWith("LSID")) return;
  chrome.storage.local.set({ accountsStale: true });
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(refreshQuietly, 2000);
});

function isGooglePage(url) {
  const { protocol, hostname } = new URL(url);
  return protocol === "https:" && (hostname === "google.com" || hostname.endsWith(".google.com"));
}

const isExtensionPage = (sender) => !!sender.url?.startsWith(chrome.runtime.getURL(""));

// Content scripts run inside Google pages, so they are the less trusted side:
// account lists are only taken from https Google pages, and the raw response
// only goes back to the extension's own pages.
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === "accounts") {
    if (!sender.url || !isGooglePage(sender.url)) return;
    storeAccounts(msg).catch((e) => console.warn("account refresh failed:", e.message));
    return;
  }
  if (msg === "refreshAccounts") {
    if (!isExtensionPage(sender)) return;
    // The raw response is for debugging the parser on the options page; it is
    // never stored.
    listAccountsFromTab()
      .then((result) =>
        storeAccounts(result).then(
          () => ({ raw: result.text }),
          (e) => ({ error: e.message, raw: result.text }),
        ),
      )
      .catch((e) => ({ error: e.message }))
      .then(sendResponse);
    return true;
  }
  // The popup reloads a tab right after changing the settings; this answers
  // once rules built from the new settings are in place.
  if (msg === "syncRules") {
    if (!isExtensionPage(sender)) return;
    syncRules()
      .then(
        () => ({}),
        (e) => ({ error: e.message }),
      )
      .then(sendResponse);
    return true;
  }
});
