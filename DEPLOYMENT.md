# LALA DIGITAL — Firebase, GitHub & Netlify Deployment Guide

## 1. Firebase Configuration & Security
- **Firebase Config**: Public client configuration lives in `firebase-applet-config.json`. Never commit service account private keys or Admin SDK JSON credentials to GitHub.
- **Firestore Rules**: Hardened security rules live in `firestore.rules` (audited with `@firebase/eslint-plugin-security-rules` and verified against `security_spec.md` / `firestore.rules.test.ts`).
- **Storage Rules**: File upload and private file protection rules live in `storage.rules`. Deploy them using:
  ```bash
  firebase deploy --only storage
  ```
- **Firebase Storage Plan Note**: Firebase Storage buckets on newer Firebase projects may require the Blaze (pay-as-you-go) plan depending on your project's billing tier. For small script/text/JSON files (`<= 120 KB`), LALA DIGITAL automatically falls back to Firestore-hosted file packages, and you can also attach external release links (e.g., GitHub Releases) at zero Storage cost.

## 2. Initial Admin Access & Bootstrap
- Public Admin signup is disabled.
- The bootstrapped owner email (`mdchalchal118@gmail.com`) is authorized in `firestore.rules` (requiring `email_verified == true` via Google Sign-In).
- Additional administrators can be authorized only by an existing Admin inside **Admin Console -> Admin Profile**, which registers their verified Firebase Auth UID in `/admins/{uid}`.
- Once signed in at `/admin/login`, visit **Dashboard Overview** and click **Import Starter Catalog** to populate editable demo tools, categories, Free Fire Top-Up products, and Guild Glory packages in Firestore.

## 3. GitHub & Netlify Deployment
1. Push your repository to GitHub (ensure `.env` or any private keys are excluded via `.gitignore`).
2. In Netlify, select **Add new site -> Import an existing project** and connect your GitHub repository.
3. Build settings (pre-configured in `netlify.toml`):
   - **Build command**: `npm run build`
   - **Publish directory**: `dist`
4. SPA routing is handled automatically by `netlify.toml` and `public/_redirects` (`/* /index.html 200`).
5. **Firebase Authorized Domains**: In Firebase Console -> **Authentication -> Settings -> Authorized domains**, add your Netlify `*.netlify.app` domain and your custom domain so Google Sign-In works in production.

## 4. Connecting a Custom Domain
1. Open **Site configuration -> Domain management** in Netlify and add your custom domain.
2. Update your DNS records (A record / CNAME) as instructed by Netlify and enable automatic HTTPS (Let's Encrypt).
3. Add the custom domain to Firebase Authentication **Authorized domains**.
