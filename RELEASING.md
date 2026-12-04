# Releasing: Chrome Web Store + Firefox Add-ons (AMO)

Both stores get the same zip, built from this one codebase. Keep one version number and one privacy story, and avoid surprises in review. The design constraints behind the listing (name, add-on ID, permissions, no build step) are in `AGENTS.md`.

- Name: **Account Pin for Google™**
- Firefox add-on ID: `account-pin@robinopletal.com`
- Homepage: `https://github.com/fourstepper/account-pin-for-google`
- Support: `https://github.com/fourstepper/account-pin-for-google/issues`
- Privacy policy: `https://github.com/fourstepper/account-pin-for-google/blob/main/PRIVACY.md` (`PRIVACY.md`; the URL works only while the repo is public)
- License: MIT (`LICENSE`)

## Privacy story

Write one privacy statement and reuse it in both stores so they never disagree.

**What the extension actually does with data (verify against the code before each release):**
- Reads the list of signed-in Google accounts from `accounts.google.com/ListAccounts` via the content script. The response also contains display names, photo URLs and Gaia IDs. Only email, order and signed-out state are kept; the raw response is never stored, and it is shown on the options page only from memory.
- Stores the parsed account list in `chrome.storage.local`, and settings (default email and per-service overrides) in `chrome.storage.sync`.
- Listens to `cookies.onChanged` only to notice sign-in/sign-out on `accounts.google.com`. It never stores or sends cookie values.
- The toolbar popup reads the active tab's URL (visible only for Google tabs, through the host permissions) to show that service's setting, and on request reloads it without `authuser=` or `/u/<x>/`. The URL is not stored or sent.
- Sends nothing to the developer or any third party. No analytics and no remote code.

**The privacy policy must cover:** what is read, where it is stored, that nothing leaves the device apart from the browser's own settings sync, no selling or sharing, how to delete the data (uninstall, or Reset to defaults then Save on the options page), a contact address, and Chrome's required **Limited Use** affirmative statement. `PRIVACY.md` covers all of these; keep it in step with the code and the store disclosures below.

## Store disclosures

### Chrome: Privacy practices tab
- **Single purpose:** "Opens selected Google services with a chosen Google account."
- **Permission justifications**, one sentence each:
  - `declarativeNetRequest`: adds `authuser=` to top-level page loads of the configured Google services.
  - `storage`: saves the user's settings and the detected account list.
  - `cookies`: detects Google sign-in/sign-out so the account list can be refreshed. Cookie values are not stored or transmitted.
  - Host permissions (`google.com`): needed for the redirect rules, for reading the signed-in account list, and for the toolbar popup to see which Google service the active tab shows.
- **Remote code:** "No."
- **Data usage:** Declare *Personally identifiable information* (email addresses) and certify the three Limited Use statements. When in doubt, disclose: under-disclosing is a rejection or takedown risk, and over-disclosing costs nothing.
- **Privacy policy URL:** see the top of this file.

### Firefox: manifest and AMO
- `data_collection_permissions.required: ["none"]` is set in the manifest (mandatory for new AMO submissions since 2025-11-03). This is correct as long as no data is transmitted off the device for storage or processing outside the extension. Recheck it whenever a feature adds network calls. Settings go through `storage.sync`, i.e. Firefox Sync, the browser's own service. Mozilla's docs define transmission as data "handled outside the add-on" and don't mention `storage.sync`; "none" assumes the browser's sync doesn't count. If a reviewer disagrees, the fallback is declaring `personallyIdentifyingInfo`.
- The AMO listing carries the privacy policy URL anyway; it builds trust.
- License on AMO: **MIT** (required for listed add-ons).

### Reviewer notes
Chrome's **Test instructions** and AMO's **Notes to reviewer** get the same text, in `store/listing.md`: sign in to two Google accounts, set the default email, open Maps and a `/u/0/` Gmail link, and see the second account. It also explains that ListAccounts is read only to map emails to account numbers, and what `cookies` is for.

## Store listings

The texts (short and long description, reviewer notes, categories) and the screenshot steps are in `store/listing.md`; keep them in step with `README.md` and `PRIVACY.md`.

| Asset | Chrome | Firefox |
|---|---|---|
| Name | Same as manifest | Same as manifest |
| Short description | Manifest `description` (≤132 chars) | Summary (≤250 chars) |
| Long description | What it does, how to set it up, limitations, trademark attribution | Same text |
| Icon | 128×128 from the package | From the manifest |
| Screenshots | 1–5 at 1280×800 or 640×400 | 1280×800 recommended |
| Promo images | Small tile 440×280 (`store/promo-tile-440x280.png`); marquee 1400×560 is optional | n/a |
| Category | Productivity / Tools | Tabs or Other |
| Support | Issues URL above | Same URL |

Listing tips:
- Screenshot the options page with **fake emails** (`personal@example.com`, `work@example.com`), never real addresses.
- State the known limitations openly (pins only on initial load, containers not handled). This leads to fewer 1-star reviews.
- Don't claim Google affiliation anywhere, including screenshots and promo art. Both listings carry the attribution line *"Google is a trademark of Google LLC."*

## Icons

`icons/icon-{16,32,48,128}.png` are rendered from `icons/icon.svg`. Artwork stays inside the 16 px transparent padding Chrome asks for. To re-render after editing the SVG, without installing anything on the host:

```
docker run --rm -v "$PWD/icons":/src:ro alpine:3.22 sh -c 'apk add -q --no-cache rsvg-convert >/dev/null && mkdir /out && for s in 16 32 48 128; do rsvg-convert -w $s -h $s /src/icon.svg -o /out/icon-$s.png; done && tar -C /out -cf - .' | tar -C icons -xf -
```

The Chrome promo tile (`store/promo-tile-440x280.png`) and GitHub/social preview (`store/social-preview-1280x640.png`) are rendered from their SVGs the same way, with the Inter font installed in the container, and `store/icon-1024.png` is rendered at 1024×1024 from `icons/icon.svg`:

```
docker run --rm -v "$PWD/store":/src:ro -v "$PWD/icons":/icons:ro alpine:3.22 sh -c 'apk add -q --no-cache rsvg-convert font-inter >&2 && mkdir /out && rsvg-convert -w 440 -h 280 /src/promo-tile.svg -o /out/promo-tile-440x280.png && rsvg-convert -w 1280 -h 640 /src/social-preview.svg -o /out/social-preview-1280x640.png && rsvg-convert -w 1024 -h 1024 /icons/icon.svg -o /out/icon-1024.png && tar -C /out -cf - .' | tar -C store -xf -
```

## CI

`.github/workflows/ci.yml` runs on every push to `main` and every pull request: `node --test`, `web-ext lint`, the build, and a check that the zip holds only the extension's files (`.github/scripts/check-zip.sh`). The zip is kept as the run's `package` artifact. In parallel, the `store-assets` job renders `popup-1280x800.png`, `options-1280x800.png` and `options-accounts-1280x800.png` from the real extension pages with a fake `chrome` stub (`.github/scripts/screenshots.mjs`, pinned `playwright-core` on the throwaway runner, no secrets) and uploads them alongside `promo-tile-440x280.png`, `icon-128.png` and `listing.md` as the `store-assets` artifact. The CI build is the one that goes to the stores, so its `--ignore-files` list is the one to keep up to date. Dependabot (`.github/dependabot.yml`) bumps the SHA-pinned actions, holding back releases younger than two weeks; `web-ext` and `playwright-core` stay pinned by hand.

## Before tagging

1. Bump `version` in `manifest.json`. Use the same number in both stores and never reuse one: AMO rejects a version number it has seen before, even if that version was deleted.
2. Add a `## <version> (<date>)` section to `CHANGELOG.md`. The release workflow refuses to run without one, or while its heading still says "unreleased", and uses it as release notes on GitHub and AMO.
3. Re-validate the unverified assumptions in `AGENTS.md` (ListAccounts format, field positions). Google can change that endpoint without notice, and a broken extension with a store listing gets 1-star reviews quickly.
4. Push to `main` and wait for CI to pass.
5. Manually test the zip from that CI run (the `package` artifact) in both browsers at the minimum versions (Firefox 142, Chrome 121) and in current stable. Firefox loads the zip directly; for Chrome, unzip it into an empty directory and Load unpacked.

To build locally instead, use a throwaway container with the source read-only, like lint (never `npx web-ext` on the host). The output goes to `web-ext-artifacts/`, which is git-ignored and has to be under your home directory for colima to share it:

```
mkdir -p web-ext-artifacts
docker run --rm -v "$PWD":/src:ro -v "$PWD/web-ext-artifacts":/out -w /src node:24-slim npx -y web-ext@10.8.0 build --artifacts-dir /out --overwrite-dest --filename 'account-pin-{version}.zip' --ignore-files '*.md' LICENSE icons/icon.svg tests store dist web-ext-artifacts
.github/scripts/check-zip.sh web-ext-artifacts/account-pin-*.zip
```

## Release

Tag the commit and push the tag: `git tag v0.5.1 && git push origin v0.5.1`. The release workflow (`.github/workflows/release.yml`) then:

1. checks that the tag matches the manifest version and that `CHANGELOG.md` has a released section for it;
2. builds and checks the package and renders the store assets with the CI workflow;
3. creates a GitHub release with `account-pin-<version>.zip` and `account-pin-<version>-store-assets.zip` attached and the changelog section as notes;
4. if set up (below), submits the zip to AMO as a new listed version, with the changelog section as release notes (`.github/scripts/amo-publish.sh`). It calls AMO API v5 with curl rather than `web-ext sign`, so no npm dependency tree runs next to the API secret. AMO signs and publishes it after its automatic review. A human review can still happen after publication, so answer reviewer emails promptly;
5. if set up, uploads the zip to the Chrome Web Store and submits it for review with `DEFAULT_PUBLISH`, so it goes live once approved (`.github/scripts/cws-publish.sh`, API v2). Expect a review of a few days; sensitive permissions (cookies, Google hosts) can stretch it. Don't release again while a review is pending: cancel the pending submission in the dashboard first.

The store jobs run in the `release` environment. With required reviewers set on it, every release waits for your approval before anything reaches a store.

**First release:** the store jobs stay off until their variables are set, because the first submission to each store has to go through the dashboard to fill in the listing. Take `account-pin-<version>.zip` and `account-pin-<version>-store-assets.zip` from the GitHub release and upload them by hand. In Chrome, submit with **deferred publishing** so you choose when it goes live after approval.

Write the changelog with reviewers in mind: AMO shows it as release notes and Chrome reviewers read it. Call out permission changes there (see `AGENTS.md` for why they're expensive).

### One-time setup of the store uploads

**GitHub** (repository Settings):
- Environments → New environment `release`. Add yourself as a required reviewer, and limit deployment branches and tags to the tag pattern `v*`.
- Optionally, a tag ruleset so only you can create `v*` tags.

**AMO:**
1. Generate API credentials at `https://addons.mozilla.org/developers/addon/api/key/`.
2. Add them as secrets of the `release` environment: `AMO_JWT_ISSUER` and `AMO_JWT_SECRET`.
3. Set the repository variable `AMO_PUBLISH` to `true` (Secrets and variables → Actions → Variables). It has to be a repository variable: job conditions can't see environment variables.

**Chrome Web Store**, through Workload Identity Federation, so no service account key is stored anywhere. Use a personal Google Cloud project:

```
PROJECT=<your project id>
REPO=fourstepper/account-pin-for-google
gcloud services enable chromewebstore.googleapis.com iamcredentials.googleapis.com sts.googleapis.com --project "$PROJECT"
gcloud iam service-accounts create account-pin-publisher --project "$PROJECT" --display-name "Account Pin Chrome Web Store publisher"
gcloud iam workload-identity-pools create github --project "$PROJECT" --location global --display-name "GitHub Actions"
gcloud iam workload-identity-pools providers create-oidc account-pin --project "$PROJECT" --location global \
  --workload-identity-pool github --display-name "account-pin releases" \
  --issuer-uri https://token.actions.githubusercontent.com \
  --attribute-mapping 'google.subject=assertion.sub,attribute.repository=assertion.repository' \
  --attribute-condition "assertion.sub == 'repo:$REPO:environment:release'"
POOL=$(gcloud iam workload-identity-pools describe github --project "$PROJECT" --location global --format 'value(name)')
gcloud iam service-accounts add-iam-policy-binding "account-pin-publisher@$PROJECT.iam.gserviceaccount.com" --project "$PROJECT" \
  --role roles/iam.workloadIdentityUser \
  --member "principalSet://iam.googleapis.com/$POOL/attribute.repository/$REPO"
gcloud iam workload-identity-pools providers describe account-pin --project "$PROJECT" --location global \
  --workload-identity-pool github --format 'value(name)'
```

The attribute condition admits only jobs of this repository that run in the `release` environment. Then:
1. In the Chrome Web Store Developer Dashboard, under Account, add the service account's email (`account-pin-publisher@<project>.iam.gserviceaccount.com`) for API access.
2. Set the repository variables `GCP_WORKLOAD_IDENTITY_PROVIDER` (the output of the last command), `GCP_SERVICE_ACCOUNT` (the service account's email), `CWS_PUBLISHER_ID` (dashboard: Publisher → Settings) and `CWS_ITEM_ID` (the item's ID, in its dashboard URL). Setting `CWS_ITEM_ID` turns the Chrome job on.

## After a release

- Install from each store on a clean profile and check that it behaves like the local build.
- Watch the support channel and store reviews. Treat policy emails from either store as urgent, since they come with deadlines.
- **Rollback:** neither store supports a real downgrade. To roll back, ship a new, higher version containing the old code. On AMO, disabling the newest version stops new installs from getting it, but existing users keep it.

---

## Release checklist (copy for each version)

```
- [ ] version bumped (manifest.json)
- [ ] CHANGELOG.md section with the release date
- [ ] unverified assumptions in AGENTS.md re-checked
- [ ] privacy policy and store disclosures still accurate
- [ ] CI green on main (tests, lint, build, package check)
- [ ] manual test with the CI zip: Firefox 142 + stable, Chrome 121 + stable
- [ ] tag v<version> pushed, release approved in the release environment
- [ ] GitHub release has the zip; AMO and Chrome jobs green (or uploaded by hand)
- [ ] installed from both stores on a clean profile
```
