// Signed-in Google accounts, in authuser order.
//
// The list comes from ListAccounts (fetched by content.js), the endpoint Chrome
// itself uses to show the accounts signed in to the browser's Google cookie
// jar. The response looks like
//   ["gaia.l.a.r", [["gaia.l.a", 1, name, email, photo, valid, 1, 0, null, 1,
//                    gaiaId, null, null, null, signedOut, verified], ...]]
// and an account's position in the list is its authuser number. Field 9 is 1
// for signed-in accounts, so it is not the signed-out flag; field 14 is, and
// is null/absent for signed-in ones. Layout follows Chromium's
// ParseListAccountsData (google_apis/gaia/gaia_auth_util.cc).

export function parseListAccounts(text) {
  const data = JSON.parse(text.replace(/^\)\]\}'\s*/, ""));
  if (!Array.isArray(data?.[1])) throw new Error("no account list in response");
  return data[1]
    .map((entry, index) => ({
      email: String(entry[3]).toLowerCase(),
      index,
      signedOut: entry[14] === 1 || entry[14] === true,
    }))
    .filter((a) => a.email.includes("@"));
}

// email -> authuser number, for accounts that are actually signed in.
export function accountIndex(accounts) {
  return new Map(accounts.filter((a) => !a.signedOut).map((a) => [a.email, a.index]));
}

export const time = (t) => new Date(t).toLocaleString();

// Why the stored account list, and with it every "opens with" shown, may not
// match the accounts signed in right now: [message, "error" | "warn"], or null
// when it does. `stored` holds the chrome.storage.local fields background.js
// writes. Age alone doesn't count: no Google page loads for a while makes the
// list old, not wrong.
export function staleness(stored) {
  const accounts = stored.accounts ?? [];
  const list = stored.accountsReadAt
    ? `the account list read ${time(stored.accountsReadAt)}`
    : accounts.length
      ? "the last account list read"
      : "";
  const using = list ? `Pinning still uses ${list}, which may be out of date.` : "Nothing is pinned until they are read.";
  if (stored.accountsError) return [`Couldn't read the signed-in accounts. ${using} Error: ${stored.accountsError}`, "error"];
  if (!list) return ["Signed-in accounts not read yet, so nothing is pinned. Open or reload any google.com page.", "error"];
  if (stored.accountsStale) return [`Waiting for a google.com page load to read the signed-in accounts again. ${using}`, "warn"];
  return null;
}
