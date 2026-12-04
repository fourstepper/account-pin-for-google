# Changelog

One entry per version, newest first. AMO shows these as release notes and Chrome reviewers read them; call out permission changes.

## 0.5.1 (2026-12-04)

First public release on the Chrome Web Store and Firefox Add-ons.

- Opens Search, Gmail, Calendar, Drive, Docs, Sheets, Slides, Forms, Meet, Chat, Maps, Photos, Keep, Contacts, Gemini, NotebookLM, Cloud Console and Analytics with the Google account you choose: a default account, per-service overrides, or off. YouTube and YouTube Music are intentionally not covered because they persist the chosen account themselves.
- Accounts are chosen by email and translated to Google's account number for this browser; email addresses never go into page addresses.
- `/u/0/` links opened from outside Google get the pinned account's `/u/<n>/`; links that already pick an account are left alone.
- Toolbar popup: pick the account for the service in the current tab and reload it with that account, set the default account, and refresh the signed-in account list. The full settings stay on the options page. No new permission: the popup sees the current tab's address only for Google tabs, through the existing host permissions.
- Permissions: `declarativeNetRequest`, `storage`, `cookies`, and access to google.com.
