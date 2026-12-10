# Account Pin for Google™

Browser extension that opens Google services with a fixed Google account (e.g. Maps always with the personal account, Cloud Console always with the work account) by adding `authuser=` to the URL. The extension knows which pages belong to which service; you pick a default email and override it per service; the extension translates each email to its signed-in account number (`authuser=<n>`) and leaves the service alone when that account isn't signed in.

## Top priority: cross-browser

The extension must work in **both Firefox and Chrome from a single codebase**, with no build step and no per-browser forks. Every change has to keep that true. Concretely:

- Manifest V3 only.
- Use `declarativeNetRequest` for URL rewriting. Do not use blocking `webRequest`: Chrome MV3 does not support it for normal installs.
- Use the `chrome.*` API namespace with promises (no callbacks, no `browser.*`). Firefox supports `chrome.*` with promises in MV3.
- Background: list both `background.service_worker` (Chrome) and `background.scripts` (Firefox) pointing at the same `background.js`, with `"type": "module"`. Background code must not rely on DOM/window APIs (Chrome runs it as a service worker) or keep in-memory state that must survive (it gets suspended in both browsers).
- All scripts are ES modules, except `content.js`: manifest-declared content scripts can't be modules in either browser, so it stays self-contained and imports nothing.
- Requests that must look like they come from Google go through `content.js`. Requests from the background or the options page carry an extension `Origin` (`chrome-extension://` or `moz-extension://`), which Google endpoints such as ListAccounts reject with 403. In MV3, content script requests carry the page's origin in both browsers.
- Browser-specific manifest keys are fine only when the other browser ignores them (`browser_specific_settings.gecko`, `minimum_chrome_version`).
- Before using any API or manifest key, check it is supported in both browsers at the minimum versions (Firefox 142, Chrome 121). If something only exists in one browser, raise it instead of shipping a one-browser feature.

## Spec

### Services and settings

Which pages belong to which service is built in, in `SERVICES` in `services.js`. Users never write URL patterns: Google products live on different hosts and paths (Maps is both `www.google.com/maps` and `maps.google.com`, Docs/Sheets/Slides/Forms share `docs.google.com`), and that knowledge belongs in the extension.

- Each service has an id, a display name and `patterns` of the form `<host>/<path-prefix>`. A pattern becomes the DNR urlFilter `||<pattern>`, so it also matches subdomains of the host, and the path is a plain prefix match (`www.google.com/maps` also matches `/mapsfoo`); this is accepted. A trailing `^` (DNR separator: `?`, `/` or end of URL) limits a pattern to the bare path: Search uses `www.google.com/^` for its homepage, plus `/search` and `/webhp`, so it doesn't swallow Maps or the other `www.google.com` paths (`/travel`, `/finance`, `/url` redirects).
- **Patterns of different services must not overlap.** Redirect rules of the same kind share one priority, so overlapping patterns would make the winner arbitrary.
- Every service is pinned the same way: `authuser=` in the query string, and `/u/0/` in the path replaced by `/u/<n>/` (see "Behaviour"). If a product turns out to need something else, that goes into its catalog entry.
- Settings are stored in `chrome.storage.sync` under `settings`: `{ defaultEmail, overrides }`. `overrides` maps a service id to an email, or to `"off"` (`OFF`) to never pin that service. A service without an override uses `defaultEmail`; if that is empty too, the service is not pinned.
- Emails must match `[a-z0-9._%+'-]+@[a-z0-9.-]+` (lowercased). The options page refuses to save invalid ones, and `pinnedEmail` treats an invalid stored email as not pinned. Emails only pick a signed-in account; they never reach a DNR rule or a URL (see "Behaviour").
- Defaults live in `DEFAULT_SETTINGS` in `services.js`: no default email and no overrides, so nothing is pinned until the user sets an account. Defaults must not contain real email addresses.
- The options page is a table with one row per service: an email field (empty means the default; signed-in accounts are suggested through a `<datalist>`), an Off checkbox, and what the service currently resolves to. When `settings` changes elsewhere (the popup, sync from another device), the page takes the new values over, unless the form has unsaved edits, so Save never silently undoes a change it didn't show.
- The toolbar popup (`action.default_popup`) covers the quick changes: a dropdown for the active tab's service (Default, each signed-in account, Off), one for the default account (None or a signed-in account), the account list with a Refresh button, and a link to the options page for everything else. Dropdowns instead of text fields mean the popup never writes an email that isn't a valid, signed-in one, except one already stored, which shows as "(not signed in)". Every change is written to `settings` at once, merged into a fresh read so it doesn't overwrite a change made elsewhere.
  - The tab's service comes from `serviceForUrl`, which mirrors the DNR urlFilter matching. `tab.url` is visible without the `tabs` permission for tabs on the host permissions, which are the only tabs a service can be on.
  - "Reload this tab with it" asks the background to rebuild the rules (`syncRules` message, answered once they are in place, extension pages only), then loads the tab's URL through `withoutAccount`: `authuser=` parameters dropped, a `/u/<x>/` segment set to `/u/0/`, rest of the query (encoding included) and fragment kept. Without that, a reload would keep the account the URL already names, usually the extension's own earlier redirect, and the allow rules would leave it alone. `/u/0/` then gets the `/u/<n>/` redirect like any load not started by a Google page, or stays account 0 when that is the pinned account or the service isn't pinned.
- Up to 0.4.x, rules were free text under `rulesText` in sync storage. That key is no longer read, and nothing is migrated from it. It isn't deleted either, so whatever it held, emails included, keeps syncing.

### Behaviour

- Only top-level page loads (`main_frame`) are touched. Never subresources, XHR or iframes. The rules don't filter on request method, so a form submitted as a top-level POST to a covered URL without `authuser=` is redirected too.
- A matching load gets `authuser=<n>` added to its query string, where `<n>` is that email's position among the accounts signed in to this browser (see "Account resolution"). Users configure emails only and never see the numbers.
- If the email is not signed in, the service is left alone. **Emails never go into a URL**: URLs end up in history, copied links and proxy logs, and settings sync to every device, including ones where that account isn't signed in, where Google would get the address along with another account's session.
- **An explicit account choice is respected**: if the URL already has `authuser=` or a `/u/<x>/` path segment (Gmail, Drive, Calendar style, or Google's own account switcher), it is left alone. The same check stops the extension's own redirects from looping.
- **Except `/u/0/`**, which Gmail, Calendar, Drive, Docs and others also use for the default account (`https://mail.google.com/mail/u/0/#inbox`), so bookmarks, history suggestions and shared links carry it without anyone having picked account 0. Treating it as a choice made pinning useless for those services (Gmail, reported 2026-11-02). It counts as a choice only when a Google page started the navigation (`excludedInitiatorDomains`), which is how the in-app account switcher gets there. Any other load (typed, bookmark, history, a link from another site) gets `/u/<n>/` instead, with the rest of the URL, fragment included, kept. With `authuser=` in the URL as well, the URL is left alone. Applies to every pattern of a pinned service except bare-path ones (ending in `^`), and not when the pinned account is number 0.
- Only `*.google.com` hosts are in scope (`host_permissions`, `http://` as well as `https://`). Redirect rules need host permission for the URL they rewrite. `https://` alone is not enough: most covered hosts redirect `http://` to `https://`, but Search (`www.google.com/`, `/search`, `/webhp`) and `calendar.google.com/` answer plain `http://` with a 200 page (curl without cookies, 2026-11-02), so unless the browser upgrades such a load to `https://` itself, it would go unpinned. YouTube (`youtube.com`) and YouTube Music (`music.youtube.com`) are intentionally excluded: both persist the chosen account and Brand Account channel themselves in their own session cookies, and YouTube Music strips `authuser=` via a 302 redirect into a 5 s `ST-*` cookie (verified with curl, 2026-12-04). Excluding them also keeps `*.youtube.com` out of `host_permissions`.
- `accounts.google.com` (part of the sign-in flow) is never touched. No service covers it, and an allow rule guards it in case one ever does. An `authuser=` on an OAuth consent URL could pick which account a third-party site gets. Other sign-in paths on `www.google.com` (`/a/<domain>/acs` for Workspace SSO, `/device` for the OAuth device flow) are outside every pattern too; keep them that way.
- The extension never runs in private windows (`"incognito": "not_allowed"`, both browsers): a private window's account list would overwrite the stored one on disk, and the rules would apply to private browsing.
- Nothing is sent anywhere but Google: the ListAccounts request, and `authuser=<n>` in rewritten URLs. The manifest declares `data_collection_permissions: none`.
- `PRIVACY.md` is the published privacy policy, and the store disclosures (see `RELEASING.md`) say the same. Any change to what the extension reads, stores or sends, or to its permissions, updates both in the same change.

### Account resolution (`content.js` → `background.js` → `accounts.js`)

Not every Google site accepts `authuser=<email>` (Maps does not), but every site accepts the number, so the extension translates emails to numbers itself.

- Source: `POST https://accounts.google.com/ListAccounts?gpsia=1&source=ChromiumBrowser&json=standard` with a one-space body, the request Chrome makes for its own account list.
- Verified with curl (2026-10-30): GET returns 400. POST with no `Origin` or any `https://*.google.com` origin returns 200 JSON with `Access-Control-Allow-Origin` echoing that origin plus credentials. POST with a `chrome-extension://` or `moz-extension://` origin returns 403. That is why the request is made by the content script on a Google page and never by the background.
- `content.js` runs in the top frame of every `https://*.google.com` page. It fetches the list when the stored one is stale or older than 5 minutes, and sends the raw response text to the background. It also answers `listAccounts` messages, for refreshes the background starts itself.
- Content scripts run inside Google pages, so the background treats them as the less trusted side. It accepts a pushed account list only when `sender.url` is an https Google page, rejects responses over 64 KB, and answers `refreshAccounts` (which returns the raw response) and `syncRules` only to the extension's own pages. These checks cover messages only: an `error` string from a content script is stored without a length limit, and content scripts can read and write `chrome.storage.local` and `chrome.storage.sync` directly in both browsers. Restricting that takes `setAccessLevel` on those areas, which is Chrome 140+ and missing in Firefox. So the checks stop malformed data, not a compromised Google page renderer, which would hold the Google session anyway.
- `background.js` parses the response (`accounts.js`) and stores only the parsed fields in `chrome.storage.local` (`accounts`, `accountsReadAt` for the last successful read, `accountsCheckedAt` for the last attempt, `accountsError`, `accountsStale`). That is local storage, not sync, because the order is specific to each browser and profile. If a refresh fails, the last known order is kept, the error is stored, `accountsReadAt` stays at the last successful read, and `accountsStale` is cleared, so the next page-load refresh waits out the 5-minute throttle. An empty response body counts as a failure.
- The raw response is never stored, because it also holds display names, photo URLs and Gaia IDs (permanent account IDs that OSINT tools use to look up public data). Error messages don't quote it, with one exception: in Chrome, a JSON parse error quotes about 10 characters around the failure point, and that ends up in `accountsError`.
- Refresh triggers:
  - any Google page load, throttled as above;
  - install and browser start;
  - an `*LSID` cookie on `accounts.google.com` changing (`cookies`; this happens when you sign in or out), which marks the list stale at once, then refreshes after a 2 s debounce. Stale only makes the next Google page load re-fetch: the DNR rules keep the old numbers until a refresh succeeds;
  - the Refresh button on the options page and in the popup.

  Refreshes the background starts go through any open Google tab (`tabs.sendMessage`). With no such tab, the list stays marked stale until the next Google page load.
- `cookies` together with the host permissions exposes every Google cookie, session cookies included, and `cookies.onChanged` hands the background each changed cookie's value. The code reads only the name and domain. The permission stays anyway: it has no install warning of its own, and without it a sign-in goes unnoticed for up to 5 minutes (the page-load throttle).
- Parsing follows Chromium's `ParseListAccountsData`: the email is field 3 and the signed-out flag is field 14 (null or absent when signed in). Field 9 is **not** the signed-out flag: treating it as one marked every signed-in account as signed out (2026-10-30). An account's position in the list is its authuser number. Signed-out accounts get no number.
- The options page's Refresh button shows the raw response (the popup's doesn't) under "Raw ListAccounts response", held in memory only. Check parsing changes against it rather than guessing.
- Every refresh rebuilds the DNR rules, because the numbers are baked into them. `syncRules` is serialized so overlapping rebuilds can't collide on rule ids.
- The options page lists the detected accounts, when they were read and whether the last check failed, what each service resolves to, and any error from the last DNR update. The popup shows the same for the active tab's service. When the list can't be trusted, a banner at the top of both says why (`staleness` in `accounts.js`) and greys out the account list and the "Opens with" column: red when the last refresh failed or nothing has been read yet, orange while `accountsStale` waits for a Google page load. Age alone doesn't mark the list stale: no Google page loads for a while makes it old, not wrong.

**Unverified assumptions to check when something breaks:** that ListAccounts answers with a single account signed in (reported 2026-11-02: it returned no account list then; not investigated. With no account signed in it returns `["gaia.l.a.r",[]]`, curl 2026-11-02), the signed-in response format (a two-account response was seen on 2026-10-30: field 9 was `1` and field 14 `null` for both signed-in accounts), field positions 3 and 14, that list position equals the authuser number, the cookie names used for sign-in/out detection, that those cookies are host-only (the check compares `cookie.domain` with `accounts.google.com` exactly, so `.accounts.google.com` would be missed), and for the `/u/0/` rewrite: that both browsers give typed, bookmark and history navigations no initiator (so `excludedInitiatorDomains` lets them through) and give in-page link clicks the page's origin, that Google's account switcher navigates from a Google page, that a reload keeps the original initiator, and that the fragment (`#inbox`) survives the redirect; for the popup's reload: that a `tabs.update` navigation has no Google initiator in either browser, so the `/u/0/` redirect applies to it.

### How it maps to DNR (`services.js` → `toDnrRules`)

Higher priority wins; at equal priority `allow` beats `redirect` (both browsers).

- Rule id 1: `allow` rule for `[?&]authuser=` on google.com, priority 3.
- Rule id 2: `allow` rule for `accounts.google.com`, priority 3.
- Rule id 3: `allow` rule for a `/u/<x>/` path segment on google.com, priority 1, so the `/u/0/` redirects outrank it and the `authuser=` redirects don't.
- Rule ids 4 and up, for every pinned service whose account is signed in, per pattern:
  - a `redirect` rule, priority 1, `queryTransform.addOrReplaceParams` setting `authuser` to that account's number;
  - unless the pattern ends in `^` or the number is 0: a `redirect` rule, priority 2, whose `regexFilter` (`defaultPathRegex`) matches that pattern's URLs with a `/u/0` segment, with `requestDomains` set to the pattern's host, `excludedInitiatorDomains` google.com, and `regexSubstitution` `\1/<n>\2`. The `/` sits between `\1` and the number because a number written right after `\1` would read as part of it.

  Other services get no rules.
- `background.js` replaces all dynamic rules on install, on startup, whenever `settings` changes, and after every account refresh. If the update fails, the previous rules stay active and the error is stored in `rulesError` and shown on the options page.

## Store constraints

Decisions made for the store listings (2026-11-02) that code changes have to respect. Packaging, disclosures and the release checklist are in `RELEASING.md`.

- **Name: "Account Pin for Google™".** Chrome's branding guidelines forbid a Google trademark as the extension name without written permission, so Google appears only as "for Google™". `README.md` and both listings carry *"Google is a trademark of Google LLC."* Nothing claims Google affiliation, and the icon (an account avatar with a push pin) has nothing resembling the Google "G".
- **Firefox add-on ID `account-pin@robinopletal.com`** (`browser_specific_settings.gecko.id`) is permanent after the first listed release; changing it makes a separate add-on.
- **No minification or bundling**, on top of the no-build-step rule: AMO asks for a source code upload when code is minified, bundled or transpiled, and plain files make review faster.
- **Permission changes are expensive.** Adding a permission disables the extension in Chrome until the user re-approves it, and Firefox prompts users. Batch them, and update `PRIVACY.md` and the store disclosures in the same change.

## Layout

- `manifest.json`: shared manifest for both browsers.
- `services.js`: service catalog, default settings, email validation, email → authuser value, what a service opens with, URL → service, URL without its account, DNR rule generation. Pure functions, no browser APIs.
- `accounts.js`: ListAccounts parsing, email → number map, why the stored list may be out of date. Pure functions.
- `content.js`: content script on Google pages; fetches ListAccounts with a Google origin.
- `background.js`: account refresh triggers and storage; turns settings + accounts into dynamic DNR rules.
- `options.html` / `options.js`: default email, per-service overrides with a resolution preview, detected accounts.
- `popup.html` / `popup.js`: toolbar popup; the active tab's service, the default account and the detected accounts.
- `icons/`: `icon.svg` is the source, the PNGs are rendered from it (command in `RELEASING.md`). The SVG is left out of the package.
- `tests/`: Node checks of `services.js` and `accounts.js` (`node --test`). Fake emails only.
- `store/`: listing texts and screenshot steps (`listing.md`), the Chrome promo tile, the GitHub/social preview (`social-preview.svg` → `social-preview-1280x640.png`), the large square icon (`icon-1024.png`), and the official Chrome Web Store and Firefox Add-ons badges used in `README.md`.
- `README.md` (doubles as the homepage), `PRIVACY.md`, `CHANGELOG.md`, `LICENSE` (MIT), `RELEASING.md` (store disclosures, packaging and the release checklist). One-time steps for the first store release are tracked in a GitHub issue, not in the repo.
- `AGENTS.md`: this file. `CLAUDE.md` only imports it.
- `.github/`: CI on every push and pull request, the release workflow for version tags (GitHub release, AMO, Chrome Web Store), their shell scripts, and Dependabot for the pinned actions. Described in `RELEASING.md`.

## Development and testing

- Lint only in a throwaway container, with the source mounted read-only (start Docker first, e.g. `colima start`):

  ```
  docker run --rm -v "$PWD":/src:ro node:24-slim npx -y web-ext@10.8.0 lint -s /src
  ```

  Never lint on the host. web-ext ships no shrinkwrap, so npx resolves its dependency tree fresh, and anything in that tree would run with your user's full access, including this folder, which both browsers load with access to every Google cookie. The `BACKGROUND_SERVICE_WORKER_IGNORED` warning is expected (it is the Chrome key). Keep web-ext pinned and bump it deliberately, to a release at least two weeks old.
- **The user tests the extension in real browsers themselves.** Do not set up or run browser automation for testing (Puppeteer, Playwright, `web-ext run`, downloaded test browsers). Stop at lint, Node checks of the pure functions in `services.js` and `accounts.js`, and `curl` probes of Google endpoints; then say what needs manual testing in each browser. The only browser automation in the repo is CI-only store screenshot rendering (`.github/scripts/screenshots.mjs`, pinned `playwright-core`, never run on the host).
- Node checks: `node --test` runs `tests/*.test.js`. They import nothing outside this repo and Node's built-ins, so unlike lint they can run on the host. Extend them when changing `services.js` or `accounts.js`.
- Loading it locally:
  - Firefox: `about:debugging` → This Firefox → Load Temporary Add-on → `manifest.json`. It is gone after a restart; a permanent install needs a Mozilla-signed `.xpi` (`web-ext sign --channel=unlisted`). Install it in each Firefox profile separately.
  - Chrome: `chrome://extensions` → Developer mode → Load unpacked. It stays installed after a restart.

## Known limitations

- The account is pinned only on the initial load. If Google switches to another account while you're on the page, the extension doesn't step in.
- The URL matching is slightly loose (subdomains, path prefixes), as described above.
- A `/u/0/` link opened from outside Google (a bookmark, Slack, a typed URL) always gets the pinned account, even when account 0 was meant. `?authuser=0` in the URL keeps account 0.
- With a default email set, every service follows it, including shared links: a work Doc opened while Docs follows the personal account lands on Google's "request access" page. Override that service or turn it off.
- `authuser=` support per product was not checked for every service in the catalog. A product that ignores it simply opens with Google's default account.
- Until the account list has been read once, which happens on the first Google page load after install, nothing is pinned. In Chrome, tabs that were already open when the extension was installed or reloaded have no content script until they are reloaded.
- Between signing in or out and the next successful account refresh, the rules use the old numbers. Those can belong to a different account by then (removing an account shifts the numbers of the ones after it), so a service can open with the wrong account.
- Firefox containers are not handled: there is one stored account list, it comes from whichever container's Google tab refreshed last, and the rules built from it apply in every container. A container whose accounts differ, or are in another order, can get the wrong account.
