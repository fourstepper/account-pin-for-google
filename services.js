// Shared between background.js, options.js and popup.js. Pure functions, no
// browser APIs.

// Google services the extension can pin, in the order the options page lists
// them. Each pattern is "<host>/<path-prefix>" and becomes the DNR urlFilter
// "||<pattern>", so it also matches subdomains of the host and any path that
// starts with the prefix. A trailing "^" (DNR separator such as "?", or end of URL)
// matches the bare path only, so "www.google.com/^" is the Search homepage but
// not www.google.com/maps. Patterns of different services must not overlap:
// all redirect rules share one priority.
//
// Every service is pinned with ?authuser=<n> (see authuserValue).
export const SERVICES = [
  { id: "search", name: "Search", patterns: ["www.google.com/^", "www.google.com/search", "www.google.com/webhp"] },
  { id: "gmail", name: "Gmail", patterns: ["mail.google.com/"] },
  { id: "calendar", name: "Calendar", patterns: ["calendar.google.com/"] },
  { id: "drive", name: "Drive", patterns: ["drive.google.com/"] },
  { id: "docs", name: "Docs", patterns: ["docs.google.com/document"] },
  { id: "sheets", name: "Sheets", patterns: ["docs.google.com/spreadsheets"] },
  { id: "slides", name: "Slides", patterns: ["docs.google.com/presentation"] },
  { id: "forms", name: "Forms", patterns: ["docs.google.com/forms"] },
  { id: "meet", name: "Meet", patterns: ["meet.google.com/"] },
  { id: "chat", name: "Chat", patterns: ["chat.google.com/"] },
  { id: "maps", name: "Maps", patterns: ["www.google.com/maps", "maps.google.com/"] },
  { id: "photos", name: "Photos", patterns: ["photos.google.com/"] },
  { id: "keep", name: "Keep", patterns: ["keep.google.com/"] },
  { id: "contacts", name: "Contacts", patterns: ["contacts.google.com/"] },
  { id: "gemini", name: "Gemini", patterns: ["gemini.google.com/"] },
  { id: "notebooklm", name: "NotebookLM", patterns: ["notebooklm.google.com/"] },
  { id: "cloudConsole", name: "Cloud Console", patterns: ["console.cloud.google.com/"] },
  { id: "analytics", name: "Analytics", patterns: ["analytics.google.com/"] },
];

// Override value that keeps a service from being pinned at all.
export const OFF = "off";

// Stored in chrome.storage.sync under "settings". `overrides` maps a service id
// to an email or OFF. Services without an override use `defaultEmail`; when
// that is empty too, they are left alone.
export const DEFAULT_SETTINGS = { defaultEmail: "", overrides: {} };

// Catches typos. Emails only pick a signed-in account; they never reach a DNR
// rule or a URL.
const EMAIL_REGEX = /^[a-z0-9._%+'-]+@[a-z0-9.-]+$/;

export function isValidEmail(value) {
  return typeof value === "string" && EMAIL_REGEX.test(value);
}

// The URL already names an account (?authuser= or a /u/<n>/ path segment),
// e.g. from the in-app account switcher. Such loads are left alone. This also
// stops our own redirects from looping, since they add one of the two.
const AUTHUSER_REGEX = "[?&]authuser=";
const ACCOUNT_PATH_REGEX = "^https?://[^/]+/([^?#]*/)?u/[^/?#]+([/?#]|$)";

// Navigations started by these pages keep their /u/0/ (see defaultPathRegex).
const GOOGLE_DOMAINS = ["google.com"];

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// /u/0/ is also the form Gmail, Calendar, Drive and others put in their URLs
// for the default account, so bookmarks, history and copied links carry it
// without anyone having picked account 0. It counts as a choice only when a
// Google page started the navigation (the in-app account switcher); other
// loads of a pattern's pages get /u/<n>/ instead. Group 1 is everything up to
// "u", group 2 everything after the 0; the "/" between them keeps the number
// from running into "\1" in the substitution. Null for patterns that end in "^":
// they cover a bare path, which has no /u/0/.
function defaultPathRegex(pattern) {
  if (pattern.endsWith("^")) return null;
  const slash = pattern.indexOf("/");
  const host = escapeRegex(pattern.slice(0, slash));
  const path = pattern.slice(slash + 1);
  // Like the urlFilter, the path is a plain prefix: "docs.google.com/document"
  // also covers /documentfoo/u/0/.
  const dirs = path === "" || path.endsWith("/") ? "(?:[^?#]*/)?" : "[^?#]*/";
  return `^(https?://(?:[^/?#]*\\.)?${host}/${escapeRegex(path)}${dirs}u)/0([/?#].*|)$`;
}

// The email a service opens with, or null when it isn't pinned. Invalid emails
// (only possible in hand-edited storage) also leave it unpinned.
export function pinnedEmail(settings, serviceId) {
  const override = settings.overrides?.[serviceId];
  if (override === OFF) return null;
  const email = override || settings.defaultEmail;
  return isValidEmail(email) ? email : null;
}

// What goes into ?authuser= for an email: its number among the signed-in
// accounts, or null when it isn't signed in, which leaves the service alone.
// Never the email itself: URLs end up in history, copied links and proxy logs,
// and settings sync to devices where that account isn't signed in.
export function authuserValue(email, index) {
  const number = index.get(email);
  return number === undefined ? null : String(number);
}

// What a service opens with, for the options page and the popup: { text, warn },
// with warn set when an account is chosen but not signed in.
export function opensWith(settings, serviceId, index) {
  const email = pinnedEmail(settings, serviceId);
  if (!email) return { text: "not pinned", warn: false };
  const value = authuserValue(email, index);
  if (!value) return { text: `not pinned: ${email} is not signed in`, warn: true };
  return { text: `authuser=${value}`, warn: false };
}

// Characters a DNR "^" separator does not match.
const NON_SEPARATOR = /[a-z0-9_.%-]/;

// The service whose patterns cover a URL, or null. Mirrors the urlFilter
// "||<pattern>" (case-insensitive, like DNR's default), so the popup offers the
// setting that applies to the open tab.
export function serviceForUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  const { hostname } = parsed;
  const rest = (parsed.pathname + parsed.search).toLowerCase();
  const covers = (pattern) => {
    const slash = pattern.indexOf("/");
    const host = pattern.slice(0, slash);
    const bare = pattern.endsWith("^");
    const path = pattern.slice(slash, bare ? -1 : undefined);
    if (hostname !== host && !hostname.endsWith(`.${host}`)) return false;
    if (!rest.startsWith(path)) return false;
    return !bare || rest.length === path.length || !NON_SEPARATOR.test(rest[path.length]);
  };
  return SERVICES.find((service) => service.patterns.some(covers)) ?? null;
}

// The URL without the account it names, so reloading it gets whatever account
// the rules pick now: authuser= parameters are dropped, and a /u/<x>/ segment
// becomes /u/0/, which the rules rewrite to the pinned account (or leave as the
// default account when the service isn't pinned). The rest of the query keeps
// its encoding; the fragment is kept.
export function withoutAccount(url) {
  const parsed = new URL(url);
  const params = parsed.search
    .slice(1)
    .split("&")
    .filter((p) => p !== "" && p.split("=")[0].toLowerCase() !== "authuser");
  parsed.search = params.length ? `?${params.join("&")}` : "";
  parsed.pathname = parsed.pathname.replace(/(^|\/)u\/[^/]+(?=\/|$)/, "$1u/0");
  return parsed.href;
}

// declarativeNetRequest rules for both Chrome and Firefox. Per pattern of every
// pinned service whose account is signed in: a redirect adding authuser=, and
// one replacing /u/0/. `index` maps email -> authuser number.
//
// Priorities, highest first (at equal priority, allow beats redirect):
//   3  allow: authuser= in the URL; sign-in pages
//   2  redirect: /u/0/ -> /u/<n>/, unless a Google page started the navigation
//   1  allow: any other /u/<x>/ in the URL; redirect: add authuser=
export function toDnrRules(settings, index) {
  const dnr = [
    {
      id: 1,
      priority: 3,
      action: { type: "allow" },
      condition: { regexFilter: AUTHUSER_REGEX, requestDomains: GOOGLE_DOMAINS, resourceTypes: ["main_frame"] },
    },
    // No service covers them, but never touch sign-in pages: an authuser= on an
    // OAuth consent URL could pick which account a third-party site gets.
    {
      id: 2,
      priority: 3,
      action: { type: "allow" },
      condition: { requestDomains: ["accounts.google.com"], resourceTypes: ["main_frame"] },
    },
    {
      id: 3,
      priority: 1,
      action: { type: "allow" },
      condition: { regexFilter: ACCOUNT_PATH_REGEX, requestDomains: GOOGLE_DOMAINS, resourceTypes: ["main_frame"] },
    },
  ];
  for (const service of SERVICES) {
    const email = pinnedEmail(settings, service.id);
    const value = email && authuserValue(email, index);
    if (!value) continue;
    const transform = {
      queryTransform: { addOrReplaceParams: [{ key: "authuser", value }] },
    };
    for (const pattern of service.patterns) {
      dnr.push({
        id: dnr.length + 1,
        priority: 1,
        action: { type: "redirect", redirect: { transform } },
        condition: { urlFilter: `||${pattern}`, resourceTypes: ["main_frame"] },
      });
      const regexFilter = defaultPathRegex(pattern);
      // /u/0/ already is account 0.
      if (!regexFilter || value === "0") continue;
      dnr.push({
        id: dnr.length + 1,
        priority: 2,
        action: { type: "redirect", redirect: { regexSubstitution: `\\1/${value}\\2` } },
        condition: {
          regexFilter,
          requestDomains: [pattern.slice(0, pattern.indexOf("/"))],
          excludedInitiatorDomains: GOOGLE_DOMAINS,
          resourceTypes: ["main_frame"],
        },
      });
    }
  }
  return dnr;
}
