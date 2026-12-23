# Security

Gear Bench runs entirely in the browser: no server, no accounts, no analytics, nothing
uploaded. Designs stay on the device, in `localStorage` or in a file the user saves.

## Reporting a problem

Please report a security problem privately, not in a public issue: use **Report a
vulnerability** on this repository's Security tab if it is there, or the email address under
Imprint & privacy in the app. You will get an answer within a week, and a fix ships as soon
as it is tested.

## What counts as untrusted

Share links, project files and `localStorage`. All three go through `readDesign` and
`migrate` in `js/state.js` and `migrateTrain` in `js/train.js`, which rebuild the design from
the defaults: known fields only, words only from a list, every number held to what the app
can draw. `tests/hostile.test.js` tries to break that, and `tests/security.test.js` checks
that no HTML or code is ever built from a string.

## How changes are published

Changes are made on a branch and reach `main` once the tests pass
(`.github/workflows/test.yml`) and the owner has agreed to the release. GitHub Pages
republishes `main` in about a minute.

## Withdrawing a bad version

1. Revert the change on `main`, or use **Settings > Pages > Unpublish site** to take the app
   down entirely. There is no service worker, so every visitor has the fixed files within
   about ten minutes (the Pages cache).
2. If the GitHub account may have been involved: change its password, check two-factor login
   and active sessions, and revoke personal access tokens and deploy keys.
3. Tell the people who use it what happened and what, if anything, they should do, such as
   saving their project to a file or clearing the site's data.
