# FF LALA HUB — Live Digital Storefront & Gaming Services Platform

FF LALA HUB is a mobile-first digital tools & Free Fire services storefront featuring:
- **Live Firebase Firestore Updates**: Admin changes to cards, packages, prices, image/video banners, banner dimensions, links, and stock status publish instantly to all visitors without redeploying code.
- **Image & Video Banner Slider**: Supports uploaded images, direct MP4/WebM videos, and privacy-enhanced YouTube embeds with Admin controls for mobile/desktop heights, full/boxed width, fit mode, corner roundness, and live preview.
- **GitHub + Netlify Auto-Deploy**: Every `git push` automatically builds `dist` and notifies visitors if a fresh app version is live.

---

## 1. Centralized Firebase Configuration

All Firebase keys and database IDs live in **one file**: `src/firebase/config.ts`.
It reads `VITE_FIREBASE_*` environment variables first and automatically falls back to `firebase-applet-config.json`.

Environment variable names (also listed in `.env.example`):
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_DATABASE_ID`
- `VITE_ADMIN_EMAIL` (owner Google account allowed to write admin changes in Firestore)

---

## 2. One-Time GitHub + Netlify Setup

1. **Push this project to GitHub**
   ```bash
   git init
   git add .
   git commit -m "Initial FF LALA HUB setup"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```

2. **Connect GitHub repo to Netlify**
   - Sign in to [Netlify](https://app.netlify.com/) -> **Add new site** -> **Import an existing project** -> select your GitHub repository.
   - Netlify reads `netlify.toml` automatically:
     - **Build command**: `npm run build`
     - **Publish directory**: `dist`
     - **SPA Redirect**: `/* -> /index.html (200)`
     - **Cache-Control**: `index.html` and `version.json` are `no-cache`, `/assets/*` are cached 1 year with content hashes.

3. **Set Environment Variables in Netlify** (optional if keeping `firebase-applet-config.json`)
   - In Netlify: **Site configuration -> Environment variables**, add the `VITE_FIREBASE_*` variables from `.env.example`.

4. **Authorize your Netlify domain in Firebase Auth**
   - Open [Firebase Console](https://console.firebase.google.com/) -> **Authentication -> Settings -> Authorized domains**.
   - Add your Netlify domain (for example `ff-lala-hub.netlify.app` or your custom domain) so Admin Google Sign-In works on the live site.

5. **Deploy Firestore Security Rules**
   - In Firebase Console -> **Firestore Database -> Rules** (or via CLI `firebase deploy --only firestore:rules`), publish `firestore.rules`.

---

## 3. How Updates Work Day-to-Day

- **Content, Prices, Cards & Banners**:
  1. Tap `FF LALA HUB` in the header **5 times quickly** (within 3 seconds) to unlock Admin (`lala999`).
  2. Click **Connect Google Admin Sync** in the Admin header (one-time per browser session).
  3. Any edit you save updates Firestore immediately—every visitor sees changes in real time, and clicking **Push Update Alert to Visitors** in Site Settings bumps `appVersion` to show visitors the `"New update available — Refresh"` banner.
- **Code / Design Updates**:
  1. Commit and push to `main`:
     ```bash
     git add .
     git commit -m "Update storefront"
     git push
     ```
  2. Netlify automatically rebuilds and generates a new `/version.json`. Visitors with an older tab open see `"New update available"` and can tap **Refresh**.
