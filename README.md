# SPL Extension

Chrome extension (Manifest V3). The user types text in the popup; the extension POSTs it to a server
and injects the response into a field on the current page, found with a CSS query selector.

## Layout

```
extension/            ← load this folder in chrome://extensions ("Load unpacked")
  manifest.json       permissions, host_permissions, managed schema
  schema.json         managed-policy schema (keep in sync with config.js)
  config.js           DEFAULTS + loadConfig() (managed policy overrides defaults)
  background.js       service worker: checks, request, injection, logging
  lib/request.js      buildAuthHeaders / buildRequest / parseResponse / sendRequest
  lib/inject.js       function injected into the page (must stay self-contained)
  lib/messages.js     popup ↔ service worker message type
  popup/              popup UI
test-page/index.html  local page with one field of each kind
scripts/              set/clear managed-policy values in the Windows registry
```

## Run it

1. `npm install` (only for the type check and the test-page server; the extension has no build step).
2. `npm run serve-test-page` and open http://localhost:8080
3. In Chrome open `chrome://extensions`, turn on **Developer mode**, **Load unpacked** → select `extension/`.
   Note the extension's ID shown there: it depends on the folder path, and the policy scripts need it.
4. Click the extension icon on the test page, type text, press **Enter**.
   - Enter sends, Shift+Enter adds a new line.
   - JSONPlaceholder echoes the text back as `title`, which goes into `#target`.

Logs: the page's DevTools console, and `chrome://extensions` → SPL Extension → **Inspect views: service worker**.

`npm run typecheck` checks the JSDoc types.

## Configuration

Every changeable value is in `extension/config.js`. Managed policy overrides it key by key.

| Key | Default |
|---|---|
| `destinationUrl` | `https://jsonplaceholder.typicode.com/posts` |
| `targetSiteUrlPattern` | `http://localhost:8080/*` ([URLPattern](https://developer.mozilla.org/docs/Web/API/URLPattern) syntax) |
| `targetSelector` | `#target` |
| `responseValuePath` | `title` (dot path, e.g. `data.items.0.text`) |
| `injectMode` | `replace` or `append` |
| `requestTimeoutMs` | `5000` |
| `fieldWaitTimeoutMs` | `2000` |
| `authType` | `none` |

Test policy values locally (current Windows user):

```powershell
.\scripts\set-dev-policy.ps1 -ExtensionId <id> -TargetSelector '#target-textarea' -InjectMode append
.\scripts\clear-dev-policy.ps1 -ExtensionId <id>
```

Managed policy is keyed by extension ID. An unpacked extension's ID changes if it's loaded from another
folder or machine; once it's published (Chrome Web Store or self-hosted), the ID stays fixed.

Then click **Reload policies** in `chrome://policy`. The popup shows `Config: managed (N)` or `Config: defaults`.
On a personal (not domain-joined) PC Chrome may ignore some policies; `chrome://policy` shows whether they applied.

## When the real server exists

- Add its origin to `host_permissions` in `manifest.json`. This is the one value that can't come from config:
  the server's CORS headers can't be changed, so Chrome needs a manifest permission for it.
- Change the request body in `buildRequest` and, if needed, the default `responseValuePath`.
- Authentication: add a type to `authType` (config.js + schema.json enum), any keys it needs, and a case in
  `buildAuthHeaders`.

## When the real target site is known

Set `targetSiteUrlPattern` and `targetSelector` (by policy or in config.js), and test against the real site,
especially if it uses React, Vue or Angular.
