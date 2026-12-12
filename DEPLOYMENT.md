# FF LALA HUB — Firebase, GitHub & Netlify Deployment Guide

## 1. Firebase Configuration & Security
- **Firebase Config**: Public client configuration lives in `firebase-applet-config.json` (and can be overridden with `VITE_FIREBASE_*` environment variables in Netlify if switching projects). Never commit service account private keys or Admin SDK JSON credentials to GitHub.
- **Firestore Rules**: Hardened security rules live in `firestore.rules`. If you edit `firestore.rules` or `storage.rules`, deploy them to Firebase (`firebase deploy --only firestore:rules,storage`). Pushing to GitHub/Netlify alone does **not** deploy Firebase rules.
- **Live CMS Data vs Local Preview**: Netlify hosts the static Vite build (`dist/`), **not** `server.ts`. Any banners, cards, or settings added in Admin Panel only appear on Netlify when saved while signed in with **Google Admin** (`Firebase Live Database Connected`), never passcode-only local preview storage (`data/cms-store.json`) or `/uploads/...` paths.

## 2. GitHub & Netlify Build Settings
- **Build command**: `npm run build`
- **Publish directory**: `dist`
- **Node version**: `22` (configured in `netlify.toml` and `.nvmrc`, required for Vite 8 + React 19)
- **Caching & Routing**: Configured in `netlify.toml` (`no-store` for `/`, `/index.html`, `/version.json`, `/site.webmanifest`; immutable caching for `/assets/*`; SPA fallback `/* -> /index.html 200`).
- **Authorized Domains**: In Firebase Console -> **Authentication -> Settings -> Authorized domains**, ensure your Netlify `*.netlify.app` domain and custom domain are added.

## 3. Verifying Updates After Pushing to GitHub
1. Confirm the Netlify deploy status shows **Published** (if **Failed**, check the Node version and build logs).
2. Open `https://your-site.netlify.app/version.json` and check that `builtAt` matches your latest deploy time.
3. Hard-refresh the site or open in an Incognito/Private window to confirm new code/banners appear cleanly.
