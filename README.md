# Church Service Treasury PWA — Complete Setup & Deployment Guide

This package contains a full **Offline-First Progressive Web App (PWA)** backed by **Firebase Authentication (Google Sign-In)**, **Cloud Firestore (with Offline Persistence)**, **Owner Admin Permissions**, **Excel & Google Sheets Export**, **A4 Print Reports**, and **Soft-Delete Trash**.

---

## Included Files

| File | Purpose |
| :--- | :--- |
| `index.html` | App markup only (HTML) |
| `styles/app.css` | All styles |
| `src/config/firebase-config.js` | Owner email, Firebase keys, storage key, categories |
| `src/state/store.js` | Pure logic: totals, duplicates, carry-over, cascade delete, sanitizers |
| `src/services/permissions.js` | Pure logic: roles, visibility, maintenance, month lock |
| `src/app/` | The app code, split by feature (see `src/app/README.md`) |
| `tests/` | Automated tests (`npm test`) |
| `manifest.json` | PWA metadata for mobile installation (RTL Arabic) |
| `sw.js` | Service Worker caching app shell + CDN libraries for offline use |
| `icon.svg` | App icon for home screen |
| `firebase.json` | Firebase Hosting configuration |
| `firestore.rules` | Security rules enforcing Owner & per-service Treasurer/Viewer roles |
| `google_apps_script.gs` | Optional script to overwrite an online Google Sheet in 1 click |

---

## Step 1: Create a Firebase Project

1. Go to the [Firebase Console](https://console.firebase.google.com/) and click **Add project**.
2. Enter a project name (e.g., `church-treasury`) and finish creating the project.
3. In the project overview, click the **Web (`</>`)** icon to register a new web app, give it a nickname, and copy the `firebaseConfig` object.

---

## Step 2: Enable Google Sign-In & Cloud Firestore

1. **Authentication:**
   - In Firebase Console, go to **Build → Authentication → Get started**.
   - Under **Sign-in method**, enable **Google**, set your support email, and click **Save**.
2. **Cloud Firestore:**
   - Go to **Build → Firestore Database → Create database**.
   - Choose **Start in production mode** and select the region closest to you (e.g., `eur3` or `europe-west1`).
   - Go to the **Rules** tab, paste the contents of `firestore.rules`, replace `'your_owner_email@gmail.com'` with **your lowercase Gmail address**, and click **Publish**.

---

## Step 3: Configure `src/config/firebase-config.js`

All settings live in one small file (not in `index.html`):

```javascript
OWNER_EMAIL: 'you@gmail.com',          // your exact Google email (lowercase)
FIREBASE_CONFIG: { apiKey: '...', authDomain: '...', projectId: '...', ... }
```

1. Set `OWNER_EMAIL` to your Google email, and use the same email in `firestore.rules` (`isOwner()`).
2. Paste your `firebaseConfig` values from Step 1. (Firebase web keys are public by design; the real protection is `firestore.rules`.)

---

## Step 4: Deploy to Firebase Hosting

1. Install Firebase CLI (if not installed):
   ```bash
   npm install -g firebase-tools
   ```
2. Log in and deploy from inside the extracted folder:
   ```bash
   firebase login
   firebase init hosting   # Choose "Use an existing project", set public directory to "." (dot), and do NOT overwrite index.html
   firebase deploy --only hosting,firestore:rules
   ```
3. Open the generated `https://<your-project>.web.app` URL in **Chrome on Android** (or desktop), tap **Install App / Add to Home Screen**, and sign in with your Owner Gmail.

---

## Step 5: Managing Services & Treasurers (Owner Panel)

Once signed in as the **Owner**:
- Click **الخدمات** to add/edit services, upload each service's logo, and pick its 2 theme colors.
- Click **شاشة المالك** to add users by their Gmail, assign them to specific services, and set their role:
  - **أمين صندوق (`treasurer`):** Can add/edit/soft-delete dues, church budgets, donations, expenses, and servants.
  - **مشاهد فقط (`viewer`):** Can view dashboards, charts, print A4 reports, and export Excel—no edit/delete buttons.
- Use **قفل الشهر 🔒** on the Dashboard to lock a month after auditing so treasurers cannot modify past records.
- Access the **Trash Log (`سجل المحذوفات`)** via **Settings (⚙️) → أدوات متقدمة → 2-step confirmation** to restore or permanently purge deleted entries.

---

## Step 6: Running Automated Tests (`npm test`)

The project includes a zero-dependency Node.js test suite under `tests/` (unit tests + the real app running inside jsdom + Firestore rules / service-worker / Apps Script checks). After `npm install` (installs jsdom only) run `npm test`.

Run from the project root:
```bash
npm test
```
