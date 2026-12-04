// Toolbar popup: the account for the open tab's service, the default account
// and the signed-in accounts. Everything else stays on the options page.
import { DEFAULT_SETTINGS, OFF, isValidEmail, opensWith, serviceForUrl, withoutAccount } from "./services.js";
import { accountIndex, staleness, time } from "./accounts.js";

const accountsWarning = document.getElementById("accounts-warning");
const tabSection = document.getElementById("tab");
const tabService = document.getElementById("tab-service");
const tabAccount = document.getElementById("tab-account");
const tabResult = document.getElementById("tab-result");
const tabError = document.getElementById("tab-error");
const defaultSelect = document.getElementById("default");
const accountList = document.getElementById("accounts");
const accountStatus = document.getElementById("account-status");
const refreshStatus = document.getElementById("refresh-status");
const rulesError = document.getElementById("rules-error");

let settings = DEFAULT_SETTINGS;
let stored = {};
// The active tab and its service. The URL is only visible for tabs on the
// extension's host permissions (google.com), which are the only ones that matter.
let tab;
let service = null;

// Signed-in accounts, plus the current choice when it isn't one of them, so a
// setting for an account that is signed out shows as such instead of vanishing.
function emailOptions(current) {
  const signedIn = (stored.accounts ?? []).filter((a) => !a.signedOut && isValidEmail(a.email)).map((a) => a.email);
  const options = signedIn.map((email) => new Option(email, email));
  if (current && current !== OFF && !signedIn.includes(current)) {
    options.push(new Option(`${current} (not signed in)`, current));
  }
  return options;
}

function render() {
  const [warning, level] = staleness(stored) ?? ["", ""];
  accountsWarning.textContent = warning;
  accountsWarning.className = level;
  document.body.classList.toggle("stale", !!warning);

  const accounts = stored.accounts ?? [];
  accountList.replaceChildren(
    ...accounts.map((a) => {
      const li = document.createElement("li");
      li.textContent = `authuser=${a.index}  ${a.email}${a.signedOut ? "  (signed out)" : ""}`;
      return li;
    }),
  );
  if (!accounts.length) accountList.textContent = "None detected.";
  accountStatus.textContent = [
    stored.accountsReadAt && `Read ${time(stored.accountsReadAt)}.`,
    stored.accountsError && `Last check ${time(stored.accountsCheckedAt)} failed.`,
  ]
    .filter(Boolean)
    .join(" ");

  const defaultEmail = settings.defaultEmail ?? "";
  defaultSelect.replaceChildren(new Option("None", ""), ...emailOptions(defaultEmail));
  defaultSelect.value = defaultEmail;

  tabSection.hidden = !service;
  if (service) {
    const override = settings.overrides?.[service.id] ?? "";
    tabService.textContent = service.name;
    tabAccount.replaceChildren(
      new Option(`Default (${defaultEmail || "not pinned"})`, ""),
      ...emailOptions(override),
      new Option("Off", OFF),
    );
    tabAccount.value = override;
    const { text, warn } = opensWith(settings, service.id, accountIndex(accounts));
    tabResult.textContent = `Opens with ${text}`;
    tabResult.className = warn ? "result warn" : "result";
  }

  rulesError.textContent = stored.rulesError
    ? `Settings not applied, the previous ones are still active: ${stored.rulesError}`
    : "";
}

// Applies a change to the stored settings, read fresh so that a change made
// elsewhere in the meantime (options page, sync) isn't overwritten.
async function update(change) {
  const { settings: current = DEFAULT_SETTINGS } = await chrome.storage.sync.get("settings");
  const next = { defaultEmail: current.defaultEmail ?? "", overrides: { ...current.overrides } };
  change(next);
  await chrome.storage.sync.set({ settings: next });
}

async function loadStored() {
  stored = await chrome.storage.local.get([
    "accounts",
    "accountsReadAt",
    "accountsCheckedAt",
    "accountsError",
    "accountsStale",
    "rulesError",
  ]);
}

chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area === "sync" && changes.settings) settings = changes.settings.newValue ?? DEFAULT_SETTINGS;
  if (area === "local") await loadStored();
  render();
});

defaultSelect.addEventListener("change", () =>
  update((s) => {
    s.defaultEmail = defaultSelect.value;
  }),
);

tabAccount.addEventListener("change", () =>
  update((s) => {
    if (tabAccount.value) s.overrides[service.id] = tabAccount.value;
    else delete s.overrides[service.id];
  }),
);

// Reloading as is would keep the account the URL already names (often the
// authuser= an earlier redirect added), so load it without one and let the
// current rules pick. Waits for the background to rebuild the rules first,
// since the settings may have changed a moment ago.
document.getElementById("reopen").addEventListener("click", async () => {
  tabError.textContent = "";
  const res = await chrome.runtime.sendMessage("syncRules");
  const error = res ? res.error : "no answer from the extension's background";
  if (error) {
    tabError.textContent = `Not reloaded, settings not applied: ${error}`;
    return;
  }
  await chrome.tabs.update(tab.id, { url: withoutAccount(tab.url) });
  window.close();
});

document.getElementById("refresh").addEventListener("click", async () => {
  refreshStatus.textContent = "Refreshing…";
  refreshStatus.className = "";
  const res = await chrome.runtime.sendMessage("refreshAccounts");
  const error = res ? res.error : "no answer from the extension's background";
  refreshStatus.textContent = error ? `Failed: ${error}` : "Done";
  refreshStatus.className = error ? "error" : "";
});

document.getElementById("options").addEventListener("click", (event) => {
  event.preventDefault();
  chrome.runtime.openOptionsPage().then(() => window.close());
});

const [{ settings: saved = DEFAULT_SETTINGS }, [active]] = await Promise.all([
  chrome.storage.sync.get("settings"),
  chrome.tabs.query({ active: true, currentWindow: true }),
  loadStored(),
]);
settings = saved;
tab = active;
service = tab?.url ? serviceForUrl(tab.url) : null;
render();
