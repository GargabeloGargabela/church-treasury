# src/app — how the code is organised

`index.html` only holds the markup. The code is plain browser scripts (no build step) loaded **in this order**
(the order is defined by the `<script>` tags at the bottom of `index.html`; a test checks it):

| Folder / file | What it does |
| :--- | :--- |
| `constants.js` | Reads settings from `src/config`, global runtime flags |
| `helpers.js` | Aliases of the pure helpers in `src/state/store.js` |
| `state.js` | The `state` object, localStorage persistence, Firestore write helpers (`fsSetDoc`, `fsDeleteDoc`) |
| `access.js` | Who is owner / can write / sees what (wraps `src/services/permissions.js`) |
| `selectors.js` | Read-only queries (servants/transactions of a service, totals) |
| `ui-common.js` | Toast, confirm dialog, modals, tab switching |
| `render/core.js` | Role visibility, service theme (colors + logo), dropdowns |
| `render/dashboard.js` | Charts, dashboard, monthly dues matrix |
| `render/lists.js` | Donations, expenses, servants, ledger |
| `render/admin.js` | Services screen, owner panel, trash, `renderAll()` |
| `export.js` | Excel, print report, Google Sheets sync |
| `firebase.js` | Sign-in and real-time Firestore listeners |
| `events/*.js` | One file per feature: each exposes a `bindXxx()` that attaches its event listeners |
| `main.js` | `init()` calls every `bindXxx()`; `pwa.js` registers the service worker |

Where do I change...?
- a calculation or permission rule -> `src/state/store.js` / `src/services/permissions.js` (and its unit test)
- what a screen shows -> `render/*.js`
- what a button does -> `events/<feature>.js`
- a new file -> add its `<script>` tag to `index.html` **and** its path to `sw.js` (CORE_ASSETS); `npm test` will remind you.
