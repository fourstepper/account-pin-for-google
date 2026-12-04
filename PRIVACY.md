# Privacy policy: Account Pin for Google™

Last updated: 4 December 2026

Account Pin for Google™ ("the extension") is a browser extension for Chrome and Firefox that opens Google services with the Google account you choose. It is not made by, affiliated with or endorsed by Google. Google is a trademark of Google LLC.

## In short

The extension sends nothing to its developer or to anyone else. It has no server, no analytics and no ads, and it loads no remote code. It reads which Google accounts are signed in to your browser, keeps the email addresses and their order on your device, and uses them only to open the Google services you configure with the account you picked.

## What the extension reads

- **The Google accounts signed in to your browser.** On Google pages (`https://*.google.com`), the extension asks Google for the list of accounts signed in to your browser (`accounts.google.com/ListAccounts`, the request the Chrome browser makes for its own account list). Google's answer contains each account's email address, display name, profile photo address and Google account ID. The extension keeps only the email address, the account's position in the list and whether it is signed out, and discards the rest. When you press **Refresh** on the options page, the full answer is shown there for troubleshooting. It is held in memory only and is gone when you close the page.
- **The address of the current tab, when you open the toolbar popup.** The popup checks it to show the setting for the Google service in that tab. The browser shows the extension the address only for Google tabs. It is not stored or sent anywhere; if you choose **Reload this tab with it**, the extension reloads that address without the account it names.
- **Google sign-in cookie changes, by name only.** To notice when you sign in or out, the extension listens for changes to Google cookies. The browser passes each changed cookie to the extension, value included. The extension looks only at the cookie's name and domain, and never stores or transmits cookies.

The extension does not track or record your browsing. It gives the browser a set of rules for which Google pages to open with which account, and the browser applies them without telling the extension which pages you visit. The extension's script on Google pages only makes the account-list request above; it does not read the pages' content. To read the account list, the extension looks for an open Google tab and checks that the list came from a Google page; it uses those page addresses for nothing else and does not keep them.

## What it stores, and where

- **On your device** (the browser's local extension storage): the account list described above, when it was last read, and the last error, if any. An error message can quote a short fragment of Google's answer.
- **In your browser's synced extension storage:** your settings, that is, the default email address and the per-service choices. If you have turned on Chrome Sync or Firefox Sync, your browser copies these settings to your other devices through its sync service, as it does for any extension's synced settings. The developer has no access to them.

## What leaves your device

- The account-list request to Google, made from a Google page with your Google cookies, the same way Google's own pages make it.
- When you open a Google service the extension pins, it adds `authuser=<number>` or `/u/<number>/` to that page's address. The number is the account's position in your browser's account list. Google receives the page request either way; email addresses are never put into page addresses.

Nothing else is sent anywhere. The extension does not sell or share data, does not use it for advertising or to determine creditworthiness, and no person reads it. It does not run in private windows.

The extension's use of the data it handles complies with the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the Limited Use requirements.

## Deleting your data

- To clear your settings, including their synced copy, press **Reset to defaults** and then **Save** on the extension's options page.
- Uninstalling the extension deletes everything it stored.
- The account list is replaced every time it is read again. Signing out of an account removes it from the next list.

## Changes and contact

Changes to this policy are published in this file; its history is in the [repository](https://github.com/fourstepper/account-pin-for-google). Questions and requests: [GitHub issues](https://github.com/fourstepper/account-pin-for-google/issues).
