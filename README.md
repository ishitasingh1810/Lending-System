# LavenderLend – Firebase setup

Files in this folder replace/add to your repo (keep your existing `styles.css` and `.github/workflows/static.yml` unchanged):

| File | What it is |
|---|---|
| `index.html` | Updated: loads the Firebase SDK and `firebase-config.js` |
| `app.js` | Updated: Firebase Auth + Firestore (falls back to browser-only demo mode if the config is not filled in) |
| `firebase-config.js` | NEW: paste your Firebase web config here |
| `firestore.rules` | NEW: security rules to publish in the Firebase console |

## 1. Create the Firebase project
1. https://console.firebase.google.com → Add project.
2. **Build → Authentication → Get started → Sign-in method → Email/Password → Enable.**
3. **Build → Firestore Database → Create database** (production mode, pick a region).
4. **Project settings → Your apps → Web (`</>`)** → register an app → copy the `firebaseConfig` values into `firebase-config.js`.

## 2. Publish the security rules
Firestore → **Rules** tab → paste the contents of `firestore.rules` → **Publish**.

## 3. Allow your GitHub Pages domain
Authentication → **Settings → Authorized domains** → add `YOUR-USERNAME.github.io`.

## 4. Make an admin
Admins cannot self-register (the rules block it). Register a normal account in the app, then in Firestore open `users/<that user's uid>` and change `role` to `admin`. Log in again, open the dashboard and use **Load demo loans** to add sample loans.

## 5. Deploy
Commit these files to `main`; your existing workflow publishes them to GitHub Pages.

## Collections used
`users`, `loans`, `investments`, `transactions`, `notifications`.

## Notes
- The Firebase web config is not secret; the rules are what protect your data.
- A loan becomes `active` (repayable) once an admin approves it and lenders fully fund it.
- Any signed-in user can read loan listings (borrower names are anonymised). Tighten this in `firestore.rules` before real use.
- Payments and investments are simulated records only; no real money moves.
