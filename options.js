import { DEFAULT_SETTINGS, OFF, SERVICES, isValidEmail, opensWith } from "./services.js";
import { accountIndex, staleness, time } from "./accounts.js";

const defaultInput = document.getElementById("default");
const known = document.getElementById("known");
const status = document.getElementById("status");
const rulesError = document.getElementById("rules-error");
const accountList = document.getElementById("accounts");
const accountStatus = document.getElementById("account-status");
const accountsWarning = document.getElementById("accounts-warning");
const refreshStatus = document.getElementById("refresh-status");
const raw = document.getElementById("raw");

let stored = {};
// The form as last filled from or saved to storage, to tell unsaved edits apart.
let filled = "";

function flash(msg, error = false) {
  status.textContent = msg;
  status.className = error ? "error" : "";
  setTimeout(() => (status.textContent = ""), 1500);
}

function item(text, className = "") {
  const li = document.createElement("li");
  li.textContent = text;
  li.className = className;
  return li;
}

function cell(...children) {
  const td = document.createElement("td");
  td.append(...children);
  return td;
}

// One table row per service, built once; render() keeps them up to date.
const rows = SERVICES.map((service) => {
  const pages = document.createElement("div");
  pages.className = "pages";
  pages.textContent = service.patterns.map((p) => p.replace(/\/\^?$/, "")).join(", ");
  const email = document.createElement("input");
  email.type = "text";
  email.spellcheck = false;
  email.setAttribute("list", "known");
  const off = document.createElement("input");
  off.type = "checkbox";
  const result = cell();
  const tr = document.createElement("tr");
  tr.append(cell(service.name, pages), cell(email), cell(off), result);
  return { service, tr, email, off, result };
});
document.getElementById("services").replaceChildren(...rows.map((r) => r.tr));

const clean = (value) => value.trim().toLowerCase();

function fill(settings) {
  defaultInput.value = settings.defaultEmail ?? "";
  for (const row of rows) {
    const override = settings.overrides?.[row.service.id] ?? "";
    row.off.checked = override === OFF;
    row.email.value = override === OFF ? "" : override;
  }
  filled = JSON.stringify(read());
}

// The settings as entered in the form, saved or not.
function read() {
  const overrides = {};
  for (const row of rows) {
    if (row.off.checked) overrides[row.service.id] = OFF;
    else if (clean(row.email.value)) overrides[row.service.id] = clean(row.email.value);
  }
  return { defaultEmail: clean(defaultInput.value), overrides };
}

function markInvalid(input) {
  const value = clean(input.value);
  input.classList.toggle("invalid", !input.disabled && value !== "" && !isValidEmail(value));
}

function render() {
  const accounts = stored.accounts ?? [];
  accountList.replaceChildren(
    ...accounts.map((a) => item(`authuser=${a.index}  ${a.email}${a.signedOut ? "  (signed out)" : ""}`)),
  );
  if (!accounts.length) accountList.textContent = "None detected.";

  const [warning, level] = staleness(stored) ?? ["", ""];
  accountsWarning.textContent = warning;
  accountsWarning.className = level;
  document.body.classList.toggle("stale", !!warning);
  accountStatus.textContent = [
    stored.accountsReadAt && `Read ${time(stored.accountsReadAt)}.`,
    stored.accountsError && `Last check ${time(stored.accountsCheckedAt)} failed.`,
  ]
    .filter(Boolean)
    .join(" ");

  rulesError.textContent = stored.rulesError
    ? `Settings not applied, the previous ones are still active: ${stored.rulesError}`
    : "";

  // Suggest the signed-in accounts in every email field.
  known.replaceChildren(...accounts.filter((a) => !a.signedOut).map((a) => new Option(a.email, a.email)));

  const settings = read();
  const index = accountIndex(accounts);
  markInvalid(defaultInput);
  for (const row of rows) {
    row.email.disabled = row.off.checked;
    row.email.placeholder = settings.defaultEmail ? `default: ${settings.defaultEmail}` : "not pinned";
    markInvalid(row.email);
    const { text, warn } = opensWith(settings, row.service.id, index);
    row.result.textContent = text;
    row.result.className = warn ? "result warn" : "result";
  }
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
  render();
}

chrome.storage.sync.get("settings").then(({ settings = DEFAULT_SETTINGS }) => {
  fill(settings);
  loadStored();
});

// The popup, or another device through sync, can change the settings while
// this page is open. Take them over unless the form has unsaved edits, which
// Save would otherwise silently undo.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local") loadStored();
  if (area === "sync" && changes.settings && JSON.stringify(read()) === filled) {
    fill(changes.settings.newValue ?? DEFAULT_SETTINGS);
    render();
  }
});

document.addEventListener("input", render);

document.getElementById("save").addEventListener("click", async () => {
  if (document.querySelector("input.invalid")) {
    flash("Not saved: fix the highlighted emails", true);
    return;
  }
  filled = JSON.stringify(read());
  await chrome.storage.sync.set({ settings: read() });
  flash("Saved");
});

document.getElementById("reset").addEventListener("click", () => {
  fill(DEFAULT_SETTINGS);
  render();
});

document.getElementById("refresh").addEventListener("click", async () => {
  refreshStatus.textContent = "Refreshing…";
  refreshStatus.className = "";
  const res = await chrome.runtime.sendMessage("refreshAccounts");
  raw.textContent = res?.raw === undefined ? "(no response)" : res.raw || "(empty response)";
  const error = res ? res.error : "no answer from the extension's background";
  refreshStatus.textContent = error ? `Failed: ${error}` : "Done";
  refreshStatus.className = error ? "error" : "";
});
