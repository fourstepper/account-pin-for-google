// Checks of the pure functions in services.js. Run with `node --test`.
// The regexes are checked with JavaScript's RegExp; the DNR filters are RE2,
// which behaves the same for the plain syntax used here.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SETTINGS,
  OFF,
  SERVICES,
  authuserValue,
  isValidEmail,
  opensWith,
  pinnedEmail,
  serviceForUrl,
  toDnrRules,
  withoutAccount,
} from "../services.js";

const PERSONAL = "personal@example.com";
const WORK = "work@example.com";
const index = new Map([
  [PERSONAL, 0],
  [WORK, 1],
]);

// "<host>/<path>" with an optional trailing "^" (bare path only).
function parsePattern(pattern) {
  const slash = pattern.indexOf("/");
  const bare = pattern.endsWith("^");
  return { host: pattern.slice(0, slash), path: pattern.slice(slash, bare ? -1 : undefined), bare };
}

// Whether two "||<pattern>" urlFilters can match the same URL: "||" also
// matches subdomains, and the path is a prefix unless the pattern is bare.
function overlaps(a, b) {
  const hostsOverlap = a.host === b.host || a.host.endsWith(`.${b.host}`) || b.host.endsWith(`.${a.host}`);
  if (!hostsOverlap) return false;
  if (a.bare && b.bare) return a.path === b.path;
  if (a.bare) return a.path.startsWith(b.path);
  if (b.bare) return b.path.startsWith(a.path);
  return a.path.startsWith(b.path) || b.path.startsWith(a.path);
}

// Applies a DNR regexSubstitution ("\1") the way the browser would.
function substitute(rule, url) {
  const match = new RegExp(rule.condition.regexFilter).exec(url);
  if (!match) return null;
  return rule.action.redirect.regexSubstitution.replace(/\\(\d)/g, (_, n) => match[n] ?? "");
}

test("service ids are unique", () => {
  const ids = SERVICES.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("patterns of different services don't overlap", () => {
  const all = SERVICES.flatMap((s) => s.patterns.map((p) => ({ service: s.id, pattern: p, ...parsePattern(p) })));
  for (const a of all) {
    for (const b of all) {
      if (a.service !== b.service) {
        assert.ok(!overlaps(a, b), `${a.service} ${a.pattern} overlaps ${b.service} ${b.pattern}`);
      }
    }
  }
});

test("no pattern covers the sign-in host or leaves host permissions", () => {
  for (const pattern of SERVICES.flatMap((s) => s.patterns)) {
    const { host } = parsePattern(pattern);
    assert.ok(!overlaps(parsePattern("accounts.google.com/"), parsePattern(pattern)), `${pattern} covers accounts.google.com`);
    assert.ok(host.endsWith(".google.com"), `${pattern} is outside the host permissions`);
  }
});

test("defaults pin nothing and hold no email", () => {
  assert.deepEqual(DEFAULT_SETTINGS, { defaultEmail: "", overrides: {} });
  assert.equal(toDnrRules(DEFAULT_SETTINGS, index).length, 3);
});

test("isValidEmail", () => {
  for (const ok of [PERSONAL, "first.last+tag@sub.example.com", "o'brien@example.com"]) assert.ok(isValidEmail(ok), ok);
  for (const bad of ["", "Personal@example.com", "personal", "a b@example.com", "@example.com", "a@", null, undefined, 1]) {
    assert.ok(!isValidEmail(bad), String(bad));
  }
});

test("pinnedEmail: override, off, default, invalid", () => {
  const settings = { defaultEmail: PERSONAL, overrides: { maps: WORK, gmail: OFF, drive: "not-an-email" } };
  assert.equal(pinnedEmail(settings, "maps"), WORK);
  assert.equal(pinnedEmail(settings, "gmail"), null);
  assert.equal(pinnedEmail(settings, "calendar"), PERSONAL);
  assert.equal(pinnedEmail(settings, "drive"), null);
  assert.equal(pinnedEmail({ defaultEmail: "", overrides: {} }, "maps"), null);
  assert.equal(pinnedEmail({ defaultEmail: "Personal@Example.com" }, "maps"), null);
});

test("authuserValue gives the number, never the email", () => {
  assert.equal(authuserValue(WORK, index), "1");
  assert.equal(authuserValue(PERSONAL, index), "0");
  assert.equal(authuserValue("other@example.com", index), null);
});

test("rules: ids, resource types, no emails", () => {
  const rules = toDnrRules({ defaultEmail: WORK, overrides: { maps: PERSONAL, meet: OFF } }, index);
  assert.deepEqual(
    rules.map((r) => r.id),
    rules.map((_, i) => i + 1),
  );
  for (const rule of rules) assert.deepEqual(rule.condition.resourceTypes, ["main_frame"]);
  assert.ok(!JSON.stringify(rules).includes("@"), "an email reached a rule");
});

test("rules: allow rules guard authuser=, sign-in hosts and /u/<x>/", () => {
  const [authuser, signIn, accountPath] = toDnrRules(DEFAULT_SETTINGS, index);
  const authuserRegex = new RegExp(authuser.condition.regexFilter);
  assert.ok(authuserRegex.test("https://www.google.com/maps?authuser=1"));
  assert.ok(authuserRegex.test("https://www.google.com/search?q=x&authuser=0"));
  assert.ok(!authuserRegex.test("https://www.google.com/search?q=authuser"));
  assert.deepEqual(authuser.condition.requestDomains, ["google.com"]);
  assert.deepEqual(signIn.condition.requestDomains, ["accounts.google.com"]);
  assert.equal(signIn.action.type, "allow");
  const pathRegex = new RegExp(accountPath.condition.regexFilter);
  assert.ok(pathRegex.test("https://mail.google.com/mail/u/1/#inbox"));
  assert.ok(pathRegex.test("https://calendar.google.com/calendar/u/0/r"));
  assert.ok(!pathRegex.test("https://mail.google.com/mail/?x=/u/1/"));
  assert.ok(!pathRegex.test("https://drive.google.com/drive/my-drive"));
  // /u/0/ redirects (priority 2) outrank the /u/<x>/ allow rule; authuser= redirects (priority 1) don't.
  assert.deepEqual([authuser.priority, signIn.priority, accountPath.priority], [3, 3, 1]);
});

test("rules: a pinned, signed-in service gets authuser= and /u/0/ redirects", () => {
  const rules = toDnrRules({ defaultEmail: "", overrides: { gmail: WORK } }, index);
  const [authuser, path] = rules.slice(3);
  assert.equal(rules.length, 5);
  assert.equal(authuser.condition.urlFilter, "||mail.google.com/");
  assert.equal(authuser.priority, 1);
  assert.deepEqual(authuser.action.redirect.transform.queryTransform.addOrReplaceParams, [{ key: "authuser", value: "1" }]);
  assert.equal(path.priority, 2);
  assert.deepEqual(path.condition.requestDomains, ["mail.google.com"]);
  assert.deepEqual(path.condition.excludedInitiatorDomains, ["google.com"]);
  assert.equal(substitute(path, "https://mail.google.com/mail/u/0/#inbox"), "https://mail.google.com/mail/u/1/#inbox");
  assert.equal(substitute(path, "https://mail.google.com/mail/u/0"), "https://mail.google.com/mail/u/1");
  assert.equal(substitute(path, "https://mail.google.com/mail/u/0?ui=2"), "https://mail.google.com/mail/u/1?ui=2");
  assert.equal(substitute(path, "http://mail.google.com/mail/u/0/"), "http://mail.google.com/mail/u/1/");
  assert.equal(substitute(path, "https://mail.google.com/mail/u/01/"), null);
  assert.equal(substitute(path, "https://mail.google.com/mail/u/2/"), null);
  assert.equal(substitute(path, "https://mail.google.com/mail/?x=/u/0/"), null);
});

test("rules: path-prefix patterns rewrite /u/0/ only under their prefix", () => {
  const rules = toDnrRules({ defaultEmail: "", overrides: { docs: WORK, maps: WORK } }, index);
  const docs = rules.find((r) => r.priority === 2 && r.condition.requestDomains[0] === "docs.google.com");
  assert.equal(substitute(docs, "https://docs.google.com/document/u/0/d/abc/edit"), "https://docs.google.com/document/u/1/d/abc/edit");
  assert.equal(substitute(docs, "https://docs.google.com/spreadsheets/u/0/d/abc/edit"), null);
  const maps = rules.find((r) => r.priority === 2 && r.condition.requestDomains[0] === "www.google.com");
  assert.equal(substitute(maps, "https://www.google.com/maps/u/0/"), "https://www.google.com/maps/u/1/");
  assert.equal(substitute(maps, "https://www.google.com/search/u/0/"), null);
});

test("rules: no /u/0/ redirect for account 0 or bare-path patterns", () => {
  const zero = toDnrRules({ defaultEmail: "", overrides: { gmail: PERSONAL } }, index);
  assert.equal(zero.length, 4);
  assert.equal(zero[3].action.redirect.transform.queryTransform.addOrReplaceParams[0].value, "0");
  const search = toDnrRules({ defaultEmail: "", overrides: { search: WORK } }, index).slice(3);
  // Three patterns, of which only /search and /webhp get a /u/0/ redirect.
  assert.deepEqual(
    search.map((r) => r.condition.urlFilter ?? r.priority),
    ["||www.google.com/^", "||www.google.com/search", 2, "||www.google.com/webhp", 2],
  );
});

test("rules: services whose account isn't signed in get none", () => {
  const rules = toDnrRules({ defaultEmail: "other@example.com", overrides: { maps: WORK } }, index);
  assert.equal(rules.length, 3 + 2 * 2); // Maps has two patterns, each with both redirects.
  assert.deepEqual(
    rules.filter((r) => r.condition.urlFilter).map((r) => r.condition.urlFilter),
    ["||www.google.com/maps", "||maps.google.com/"],
  );
});

test("opensWith: number, not pinned, not signed in", () => {
  const settings = { defaultEmail: PERSONAL, overrides: { maps: WORK, gmail: OFF, drive: "gone@example.com" } };
  assert.deepEqual(opensWith(settings, "maps", index), { text: "authuser=1", warn: false });
  assert.deepEqual(opensWith(settings, "search", index), { text: "authuser=0", warn: false });
  assert.deepEqual(opensWith(settings, "gmail", index), { text: "not pinned", warn: false });
  assert.deepEqual(opensWith(DEFAULT_SETTINGS, "maps", index), { text: "not pinned", warn: false });
  assert.deepEqual(opensWith(settings, "drive", index), { text: "not pinned: gone@example.com is not signed in", warn: true });
});

test("serviceForUrl finds the service whose patterns cover a URL", () => {
  const id = (url) => serviceForUrl(url)?.id ?? null;
  assert.equal(id("https://www.google.com/maps/@50,14,12z?authuser=1"), "maps");
  assert.equal(id("https://maps.google.com/"), "maps");
  assert.equal(id("https://mail.google.com/mail/u/1/#inbox"), "gmail");
  assert.equal(id("https://docs.google.com/spreadsheets/d/x/edit"), "sheets");
  assert.equal(id("https://docs.google.com/Document/d/x"), "docs");
  assert.equal(id("http://www.google.com/"), "search");
  assert.equal(id("https://www.google.com/?hl=en"), "search");
  assert.equal(id("https://www.google.com/search?q=x"), "search");
  // Not covered: YouTube/YouTube Music, other www.google.com paths, sign-in host, other sites.
  assert.equal(id("https://www.youtube.com/watch?v=x"), null);
  assert.equal(id("https://music.youtube.com/watch?v=x"), null);
  assert.equal(id("https://www.google.com/travel"), null);
  assert.equal(id("https://www.google.com/a/example.com/acs"), null);
  assert.equal(id("https://accounts.google.com/ServiceLogin"), null);
  assert.equal(id("https://docs.google.com/"), null);
  assert.equal(id("https://example.com/maps"), null);
  assert.equal(id("https://notgoogle.com/mail.google.com/"), null);
  assert.equal(id("about:blank"), null);
  assert.equal(id("not a url"), null);
});

test("serviceForUrl agrees with the redirect rules for every pattern", () => {
  for (const service of SERVICES) {
    for (const pattern of service.patterns) {
      const url = `https://${pattern.replace(/\^$/, "")}`;
      assert.equal(serviceForUrl(url)?.id, service.id, url);
    }
  }
});

test("withoutAccount drops authuser= and resets /u/<x>/", () => {
  assert.equal(withoutAccount("https://www.google.com/maps/@50,14,12z?authuser=1"), "https://www.google.com/maps/@50,14,12z");
  assert.equal(
    withoutAccount("https://www.google.com/search?q=a%20b&authuser=2&hl=en"),
    "https://www.google.com/search?q=a%20b&hl=en",
  );
  assert.equal(withoutAccount("https://www.google.com/search?AuthUser=1&q=x"), "https://www.google.com/search?q=x");
  assert.equal(withoutAccount("https://mail.google.com/mail/u/1/#inbox"), "https://mail.google.com/mail/u/0/#inbox");
  assert.equal(withoutAccount("https://drive.google.com/drive/u/2"), "https://drive.google.com/drive/u/0");
  assert.equal(
    withoutAccount("https://calendar.google.com/calendar/u/1/r?authuser=1"),
    "https://calendar.google.com/calendar/u/0/r",
  );
  // Nothing to drop: unchanged, including "u" segments that aren't /u/<x>/.
  assert.equal(withoutAccount("https://docs.google.com/document/d/abc/edit"), "https://docs.google.com/document/d/abc/edit");
  assert.equal(withoutAccount("https://www.google.com/user/x?useful=1"), "https://www.google.com/user/x?useful=1");
});

test("withoutAccount's /u/0/ is what the /u/0/ redirect matches", () => {
  const rules = toDnrRules({ defaultEmail: WORK, overrides: {} }, index);
  const url = withoutAccount("https://mail.google.com/mail/u/1/#inbox");
  const redirected = rules.map((r) => r.condition.regexFilter && r.action.redirect && substitute(r, url)).find(Boolean);
  assert.equal(redirected, "https://mail.google.com/mail/u/1/#inbox");
});
