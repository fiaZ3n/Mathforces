# Mathforces — Native Node.js Edition

Mathforces is served by **one Node.js + Express process**. The browser frontend is plain HTML, CSS and JavaScript. There is no Vite, React, JSX, Rollup, frontend bundler, `client/dist`, or frontend build step.

## Requirements

- Node.js 20 or newer (Node 22 LTS recommended; Node 26 should work).
- npm.
- MongoDB local or MongoDB Atlas.

## Run locally (Termux / Android / macOS / Windows / Linux)

1. Extract the ZIP and open a terminal in the `mathforces-nodejs` folder.
2. Install dependencies:

   ```bash
   npm install
   ```

3. Create your environment file:

   ```bash
   cp .env.example .env
   ```

   Windows Command Prompt: `copy .env.example .env`.

4. Open `.env` and configure at least:

   ```env
   NODE_ENV=development
   PORT=8080
   CLIENT_URL=http://localhost:8080
   MONGODB_URI=mongodb://127.0.0.1:27017/mathforces
   JWT_SECRET=replace_with_a_random_secret_of_at_least_32_characters
   EMAIL_VERIFICATION_URL=http://localhost:8080
   PUBLIC_API_URL=http://localhost:8080/api
   ```

   For Termux, MongoDB Atlas is the easiest database option if you do not have a MongoDB server running locally. Put your existing Atlas URI in `MONGODB_URI`; do not paste it into chats or commit `.env`.

5. Start the application:

   ```bash
   npm start
   ```

   Or use Node's built-in watcher while developing:

   ```bash
   npm run dev
   ```

6. Open **http://127.0.0.1:8080** in the browser on the same device.

Stop the server with `Ctrl+C`. Do not run a separate frontend command. `npm run build` is not used.

### Termux notes

The earlier Rollup Android native-binary problem is avoided: this project has no Vite, Rollup, React, or native frontend build dependency.

**Important for Termux on Android:** do not run `npm install` from shared storage such as `/storage/emulated/0/Download`. Android shared storage does not support the symbolic links npm creates in `node_modules/.bin`, which can cause `EACCES` errors. Copy the extracted project into Termux's private home directory first:

```bash
mkdir -p ~/projects
cp -r /storage/emulated/0/Download/mathforces-nodejs ~/projects/
cd ~/projects/mathforces-nodejs
npm install
```

If your project is in another Download folder, adjust the source path. Continue with `.env` setup and `npm start` after installation.

## Optional integrations

- **Email verification and email-change confirmation:** configure `RESEND_API_KEY` and `RESEND_FROM_EMAIL` with a verified sender.
- **Google sign-in:** configure `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Add `http://localhost:8080` (and your production origin) to the Google OAuth client's authorized JavaScript origins. Set `CLIENT_URL` to the same origin. The browser receives only the public client ID; the secret stays on the server.
- **Profile image uploads:** configure `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`.
- **Administrator bootstrap:** set `ADMIN_ACCOUNTS` to the documented JSON array format in `.env`. Existing administrator accounts are not overwritten. Keep administrator credentials private.
- **Olympiad datasets:** the Hugging Face dataset variables in `.env.example` can be adjusted if the upstream collection changes.

Features that depend on an optional provider remain unavailable until that provider is configured; the application does not pretend an email or cloud upload succeeded when the provider is missing.

## Validation commands

```bash
npm run check   # syntax and frontend checks; no build
npm test        # unit and source-level regression tests
npm start       # run the application
```

## Deploy to Railway / a single Node host

- Build command: `npm install` (or leave blank if Railway installs dependencies automatically).
- Start command: `npm start`.
- Health check path: `/api/health`.
- Set `NODE_ENV=production`, the public HTTPS `CLIENT_URL`, `EMAIL_VERIFICATION_URL`, `PUBLIC_API_URL`, `MONGODB_URI`, and a strong `JWT_SECRET`.
- Configure optional Resend, Google and Cloudinary variables if those integrations are required.
- Persist `server/storage/pdfs` with a persistent volume or move PDF storage to durable object storage; ephemeral host filesystems may be cleared on redeploy.

## Main features

- Email/password registration, verification, login, logout, secure password recovery and Google OAuth (when configured).
- Complete-profile onboarding, profile editing, avatar upload/randomization, email change confirmation, password change and account deactivation.
- Problem library, progress state, bookmarks, MCQ timed attempts, approaches and tag filters/requests.
- Contest listing, registration, contest workspace, answer submissions, standings and manual administrator grading/publication.
- Submission history and private submission details; unpublished marks and feedback remain hidden.
- User profile, activity heatmap, topic/tag solve summary and an Analytics workspace with activity and topic visualizations.
- Discussions, community contributions/resources, notifications, leaderboard and Olympiad/NuminaMath/IMC archive.
- Admin dashboard, question create/edit/archive, approved tag catalog and request moderation, tag rename/merge, scoped permissions, account suspension/reactivation/anonymization, multi-problem contest authoring, contest/contribution/submission workflows and audit logs.

## Important product boundaries

- Contest proofs are **not** judged by an AI model. Submissions remain pending until an authorized administrator manually grades them. Marks and ranks remain hidden until results are published.
- The frontend now uses a cinematic dark-space visual system with astronomy artwork, responsive sidebar navigation, a global search bar, redesigned landing and authentication screens, a dedicated contribution hub, and an Analytics page. Grid backgrounds, glow effects and box shadows are intentionally not used. Exact pixel-for-pixel parity with every reference screenshot is not guaranteed.


## SEO setup

The Express server now serves route-aware title/description metadata, canonical URLs, Open Graph and Twitter preview tags, homepage JSON-LD structured data, `robots.txt`, and an XML sitemap. The homepage includes crawlable semantic content in the initial HTML response. Private workspace pages are marked `noindex`; eligible published problem pages and public contest pages are listed in the sitemap.

Set `SITE_URL` to the canonical public origin in production (for example, `https://your-domain.example`). For local development, keep `SITE_URL=http://localhost:8080`. The Open Graph preview image uses the included `public/assets/space-hero.webp`.

After deployment, check `/robots.txt` and `/sitemap.xml`, then submit the sitemap in Google Search Console and verify the canonical domain. Search indexing and social-card appearance depend on external crawlers and cannot be guaranteed from a local test.
