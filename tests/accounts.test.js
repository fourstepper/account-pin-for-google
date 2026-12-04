// Checks of the pure functions in accounts.js. Run with `node --test`.
// Responses are built in the documented ListAccounts layout with fake data;
// check real changes against the options page's raw response instead.

import { test } from "node:test";
import assert from "node:assert/strict";
import { accountIndex, parseListAccounts, staleness } from "../accounts.js";

// One ListAccounts entry: field 3 is the email, field 9 is 1 for signed-in
// accounts, field 14 is the signed-out flag.
function entry(email, signedOut = null) {
  const e = ["gaia.l.a", 1, "Name", email, "https://example.com/photo.jpg", 1, 1, 0, null, 1, "123", null, null, null];
  if (signedOut !== undefined) e.push(signedOut);
  return e;
}

const response = (...entries) => JSON.stringify(["gaia.l.a.r", entries]);

test("two signed-in accounts, in list order", () => {
  assert.deepEqual(parseListAccounts(response(entry("Personal@Example.com"), entry("work@example.com"))), [
    { email: "personal@example.com", index: 0, signedOut: false },
    { email: "work@example.com", index: 1, signedOut: false },
  ]);
});

test("field 14 marks signed-out accounts; field 9 doesn't", () => {
  const accounts = parseListAccounts(
    response(entry("personal@example.com", 1), entry("work@example.com", true), entry("other@example.com", undefined)),
  );
  assert.deepEqual(
    accounts.map((a) => a.signedOut),
    [true, true, false],
  );
});

test("XSSI prefix is stripped", () => {
  const accounts = parseListAccounts(`)]}'\n${response(entry("personal@example.com"))}`);
  assert.equal(accounts[0].email, "personal@example.com");
});

test("entries without an email are dropped but keep the others' numbers", () => {
  const accounts = parseListAccounts(response(entry(null), entry("work@example.com")));
  assert.deepEqual(accounts, [{ email: "work@example.com", index: 1, signedOut: false }]);
});

test("no account signed in", () => {
  assert.deepEqual(parseListAccounts('["gaia.l.a.r",[]]'), []);
});

test("unexpected responses throw", () => {
  assert.throws(() => parseListAccounts('["gaia.l.a.r"]'), /no account list/);
  assert.throws(() => parseListAccounts("{}"), /no account list/);
  assert.throws(() => parseListAccounts("<html>"), SyntaxError);
});

test("accountIndex maps signed-in emails to their number", () => {
  const index = accountIndex([
    { email: "personal@example.com", index: 0, signedOut: true },
    { email: "work@example.com", index: 1, signedOut: false },
  ]);
  assert.deepEqual([...index], [["work@example.com", 1]]);
});

test("staleness: fresh list, failed refresh, never read, waiting for a page load", () => {
  const accounts = [{ email: "personal@example.com", index: 0, signedOut: false }];
  const readAt = Date.UTC(2026, 10, 1);
  assert.equal(staleness({ accounts, accountsReadAt: readAt }), null);
  assert.equal(staleness({ accounts, accountsReadAt: readAt, accountsError: "boom" })[1], "error");
  assert.match(staleness({ accounts, accountsReadAt: readAt, accountsError: "boom" })[0], /Pinning still uses .* Error: boom$/);
  assert.equal(staleness({})[1], "error");
  assert.match(staleness({ accountsError: "boom" })[0], /Nothing is pinned until they are read/);
  assert.equal(staleness({ accounts, accountsReadAt: readAt, accountsStale: true })[1], "warn");
  // An empty list that was read successfully is not stale.
  assert.equal(staleness({ accounts: [], accountsReadAt: readAt }), null);
});
