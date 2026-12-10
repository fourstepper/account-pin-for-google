# Account Pin for Google™

<p>
  <a href="https://chromewebstore.google.com/detail/account-pin-for-google/bdgnbboenhgedddchcmkleccjfblfcoh"><img src="store/chrome-web-store-badge.png" alt="Available in the Chrome Web Store" height="58"></a>
  &nbsp;
  <a href="https://addons.mozilla.org/firefox/addon/account-pin-for-google/"><img src="store/firefox-addons-badge.svg" alt="Get the add-on for Firefox" height="58"></a>
</p>

A Chrome and Firefox extension that opens Google services with a fixed Google account: Maps always with your personal account, Cloud Console always with your work account, and so on.

With several Google accounts signed in, Google opens most services with the first one. Account Pin adds the account's number to the address when you open a service (`authuser=<n>`, or `/u/<n>/` in place of `/u/0/`), so it starts with the account you chose. Links that already pick an account, such as Google's own account switcher, are left alone.

Google is a trademark of Google LLC. This extension is not made by, affiliated with or endorsed by Google.

## Setup

1. Sign in to your Google accounts as usual, then open or reload any google.com page so the extension can read which accounts are signed in.
2. Click the extension's toolbar button (it may start in the browser's extensions menu; pin it to the toolbar from there). Pick a default account, or an account for the service open in the current tab.
3. For the full list of services, open **All services and settings…** from there, or the extension's options: set a default account, override it for the services that should use another one, or turn services off.

The popup and the options page show which account a service will open with. After changing the account for the open tab, **Reload this tab with it** reopens the page with that account. Accounts are picked by email address; the extension translates the email to Google's account number for this browser, and leaves the service alone when that account isn't signed in.

## Services

Most Google web apps default back to the first signed-in account (`0`) on every visit unless the URL says otherwise. Account Pin covers those services by adding `?authuser=<n>` on initial loads and rewriting `/u/0/` to `/u/<n>/` on links opened from outside Google (bookmarks, typed addresses, links from other sites).

### Covered

| Service | Addresses | How it handles accounts |
|---|---|---|
| Search | `www.google.com` (`/`, `/search`, `/webhp`) | Defaults to account 0; accepts `?authuser=<n>` |
| Gmail | `mail.google.com` | Uses `/u/<n>/` paths (defaults to `/u/0/`); accepts `?authuser=<n>` |
| Calendar | `calendar.google.com` | Uses `/u/<n>/` paths (defaults to `/u/0/`); accepts `?authuser=<n>` |
| Drive | `drive.google.com` | Uses `/u/<n>/` paths (defaults to `/u/0/`); accepts `?authuser=<n>` |
| Docs, Sheets, Slides, Forms | `docs.google.com` (`/document`, `/spreadsheets`, `/presentation`, `/forms`) | Use `/u/<n>/` paths (default to `/u/0/`); accept `?authuser=<n>` |
| Meet | `meet.google.com` | Defaults to account 0; accepts `?authuser=<n>` |
| Chat | `chat.google.com` | Uses `/u/<n>/` paths (defaults to `/u/0/`); accepts `?authuser=<n>` |
| Maps | `www.google.com/maps`, `maps.google.com` | Defaults to account 0; accepts `?authuser=<n>` |
| Photos | `photos.google.com` | Uses `/u/<n>/` paths (defaults to `/u/0/`); accepts `?authuser=<n>` |
| Keep | `keep.google.com` | Uses `/u/<n>/` paths (defaults to `/u/0/`); accepts `?authuser=<n>` |
| Contacts | `contacts.google.com` | Uses `/u/<n>/` paths (defaults to `/u/0/`); accepts `?authuser=<n>` |
| Gemini | `gemini.google.com` | Uses `/u/<n>/` paths (defaults to `/u/0/`); accepts `?authuser=<n>` |
| NotebookLM | `notebooklm.google.com` | Defaults to account 0; accepts `?authuser=<n>` |
| Cloud Console | `console.cloud.google.com` | Defaults to account 0; accepts `?authuser=<n>` |
| Analytics | `analytics.google.com` | Defaults to account 0; accepts `?authuser=<n>` |

### Not covered

- **YouTube (`youtube.com`) and YouTube Music (`music.youtube.com`)**: persist the chosen account and Brand Account channel themselves in their own session cookies, so URL-based pinning isn't needed and conflicts with their in-app switcher (and YouTube Music strips `authuser=` via a 302 redirect). The extension does not request access to `youtube.com`.
- **Sign-in and OAuth pages (`accounts.google.com`, `www.google.com/a/*/acs`, `www.google.com/device`)**: never modified, so pinning cannot pick which account is handed to a third-party sign-in flow.

## Permissions

- **declarativeNetRequest**: adds `authuser=` to the address of the Google services you configured when you open them.
- **storage**: saves your settings and the list of signed-in accounts.
- **cookies**: notices when you sign in to or out of Google, so the account list is read again. Cookie values are not stored or sent anywhere.
- **Access to google.com**: needed to rewrite those addresses, to read the signed-in account list from a Google page, and for the toolbar popup to see which Google service the current tab shows.

The extension sends nothing to the developer or anyone else. See the [privacy policy](PRIVACY.md).

## Known limitations

- The account is picked only when a page is opened. If you switch accounts inside a Google service, the extension doesn't step in.
- Shared links follow your settings too: a work document opened while Docs is pinned to your personal account lands on Google's "request access" page. Override or turn off that service.
- A `/u/0/` link opened from outside Google (a bookmark, a chat message, a typed address) opens with the pinned account. Add `?authuser=0` to keep account 0.
- Right after you sign in or out, a service can briefly open with the wrong account, until the account list has been read again.
- Firefox containers are not supported: the extension keeps one account list for all containers.
- The extension doesn't run in private windows.

## Development

No build step: the same files load in Chrome (`chrome://extensions`, Developer mode, Load unpacked) and Firefox (`about:debugging`, This Firefox, Load Temporary Add-on, pick `manifest.json`). `node --test` runs the checks of the pure functions. See [AGENTS.md](AGENTS.md) for the design, [RELEASING.md](RELEASING.md) for releases and [CHANGELOG.md](CHANGELOG.md) for changes.

## License

[MIT](LICENSE)
