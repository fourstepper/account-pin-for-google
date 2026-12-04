# Store listing texts

Paste-ready texts for the Chrome Web Store and Firefox Add-ons (AMO) listings. Keep them in step with `README.md`, `PRIVACY.md` and the code; disclosures and permission justifications are in `RELEASING.md`.

## Name

Account Pin for Google™

## Short description

Chrome takes it from the manifest `description` (at most 132 characters, currently 129). Use the same text as the AMO summary (at most 250):

```
Opens each Google service with the account you choose, e.g. Maps with your personal account and Cloud Console with your work one.
```

## Long description

Same text in both stores (Chrome's description field and AMO's description).

```
Account Pin opens each Google service with the Google account you choose.

With several Google accounts signed in, Google opens most services with your first account. Account Pin lets you pick instead: Maps and Photos always with your personal account, Cloud Console and Analytics always with your work account, Gmail with whichever you like.

HOW IT WORKS
- Pick a default account and, if you like, a different account for individual services, or turn services off. The toolbar button switches the account for the service you're on.
- When you open a pinned service, Account Pin adds the account's number to the address (authuser=<n>, or /u/<n>/ in place of /u/0/), so the page opens with that account.
- Links that already pick an account, such as Google's own account switcher, are left alone.
- If the chosen account isn't signed in, the service opens as usual.

Supported services: Search, Gmail, Calendar, Drive, Docs, Sheets, Slides, Forms, Meet, Chat, Maps, Photos, Keep, Contacts, Gemini, NotebookLM, Cloud Console and Analytics.
Not covered: YouTube and YouTube Music (they remember the chosen account and channel on their own) and Google sign-in pages.

SETUP
1. Sign in to your Google accounts as usual.
2. Open or reload any google.com page, so Account Pin can see which accounts are signed in.
3. Click Account Pin's toolbar button, or open its options, and choose your accounts.

PRIVACY
Account Pin reads the list of Google accounts signed in to your browser from Google and keeps only the email addresses and their order, on your device. Your settings stay in your browser, which syncs them if you use Chrome Sync or Firefox Sync. Nothing is sent to the developer or anyone else: no analytics, no ads, no remote code. Email addresses never go into page addresses.
Privacy policy: https://github.com/fourstepper/account-pin-for-google/blob/main/PRIVACY.md

KNOWN LIMITATIONS
- The account is picked only when a page is opened. If you switch accounts inside a service, Account Pin doesn't step in.
- Shared links follow your settings too: a work document opened while Docs is pinned to your personal account lands on Google's "request access" page. Override or turn off that service.
- A /u/0/ link opened from outside Google (a bookmark, a chat message) opens with the pinned account. Add ?authuser=0 to keep account 0.
- Right after you sign in or out, a service can briefly open with the wrong account, until the account list has been read again.
- Firefox containers are not supported.
- Account Pin doesn't run in private windows.

Open source (MIT): https://github.com/fourstepper/account-pin-for-google
Questions and bug reports: https://github.com/fourstepper/account-pin-for-google/issues

Google is a trademark of Google LLC. Account Pin is not made by, affiliated with or endorsed by Google.
```

## Reviewer notes

Chrome's **Test instructions** and AMO's **Notes to reviewer**.

```
The extension has no account or login of its own. To see it work, the browser needs at least two Google accounts signed in.

1. Sign in to two Google accounts (Google's account menu > Add another account).
2. Open or reload any google.com page. The extension reads the signed-in account list from https://accounts.google.com/ListAccounts. The request is made from the Google page because Google rejects it from an extension origin. Only the email addresses and their order are kept, to translate an email into Google's authuser number.
3. Open the extension's options. The signed-in accounts are listed at the bottom. Set "Default account" to the second account's email and press Save.
4. Type https://www.google.com/maps in the address bar. The address gets authuser=1 and Maps opens with the second account.
5. Type https://mail.google.com/mail/u/0/ in the address bar. It becomes /mail/u/1/ and Gmail opens with the second account.
6. On the Gmail tab, click the extension's toolbar button. Under "Gmail (this tab)", pick the first account and press "Reload this tab with it". Gmail reopens with the first account. The popup reads the tab's address only to find its service, and doesn't store it.

Permissions: "cookies" is used only to notice sign-in and sign-out (changes to the LSID cookies on accounts.google.com), so the account list is read again. Cookie values are never stored or sent. The extension sends nothing to the developer or any third party and loads no remote code. There is no build step: the package holds the unminified files from https://github.com/fourstepper/account-pin-for-google.
```

## Category

- Chrome: Productivity > Tools
- AMO: Other

## Images

- Icon: `icons/icon-128.png` (in the package).
- Chrome small promo tile (440×280): `store/promo-tile-440x280.png`, rendered from `store/promo-tile.svg`.
- Screenshots: rendered automatically in CI by `.github/scripts/screenshots.mjs` (`popup-1280x800.png`, `options-1280x800.png` and `options-accounts-1280x800.png`) and bundled in the `store-assets` workflow artifact and `account-pin-<version>-store-assets.zip` on each GitHub release. Manual fallback steps are below.

## Screenshots

Take them in a **separate browser profile** with no Google account and no Google tab open, so the options page shows only fake data and nothing overwrites it.

1. Load the extension in that profile and open its options page in a tab (Chrome: `chrome-extension://<id>/options.html`; Firefox: the `moz-extension://…/options.html` address from about:debugging).
2. Open the developer console on that tab and paste:

   ```js
   const now = Date.now();
   await chrome.storage.local.set({
     accounts: [
       { email: "personal@example.com", index: 0, signedOut: false },
       { email: "work@example.com", index: 1, signedOut: false },
     ],
     accountsReadAt: now,
     accountsCheckedAt: now,
     accountsError: null,
     accountsStale: false,
   });
   await chrome.storage.sync.set({
     settings: {
       defaultEmail: "personal@example.com",
       overrides: { calendar: "work@example.com", cloudConsole: "work@example.com", analytics: "work@example.com", gemini: "work@example.com", search: "off" },
     },
   });
   location.reload();
   ```

3. Capture at 1280×800: Chrome DevTools device toolbar (Responsive, 1280×800) > ⋮ > Capture screenshot; Firefox Responsive Design Mode (1280×800) > camera icon. The page is taller than 800 px, so zoom out (about 80%) for one shot of the whole table, or take two: the service table, and the account list.

Check every screenshot for real email addresses, names or avatars before uploading.
