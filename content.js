// Runs on Google pages and reads the signed-in account list from there.
// ListAccounts answers 403 to any request carrying an extension Origin (the
// background and the options page), but accepts google.com origins, and in
// MV3 content script requests carry the page's origin in both Chrome and
// Firefox. Parsing and storing happen in the background.

const LIST_ACCOUNTS_URL =
  "https://accounts.google.com/ListAccounts?gpsia=1&source=ChromiumBrowser&json=standard";
const REFRESH_AFTER_MS = 5 * 60 * 1000;

async function listAccounts() {
  try {
    // Same request Chromium makes: a POST with a one-space body. GET is rejected.
    const res = await fetch(LIST_ACCOUNTS_URL, { method: "POST", body: " ", credentials: "include" });
    if (!res.ok) return { error: `ListAccounts returned HTTP ${res.status}` };
    return { text: await res.text() };
  } catch (e) {
    return { error: `ListAccounts request failed: ${e.message}` };
  }
}

// On-demand refresh from the background (options page button, sign-in/out).
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg !== "listAccounts") return;
  listAccounts().then(sendResponse);
  return true;
});

chrome.storage.local
  .get(["accountsCheckedAt", "accountsStale"])
  .then(async ({ accountsCheckedAt = 0, accountsStale = true }) => {
    if (!accountsStale && Date.now() - accountsCheckedAt < REFRESH_AFTER_MS) return;
    chrome.runtime.sendMessage({ type: "accounts", ...(await listAccounts()) });
  });
