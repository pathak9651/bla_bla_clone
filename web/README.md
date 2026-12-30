# RideGo Web (Next.js PWA)

Mobile-first Next.js Progressive Web App sharing the same Express/PostgreSQL backend and REST/Socket.IO APIs as the Expo mobile app.

## Local development

```bash
cd web
cp .env.example .env.local   # set NEXT_PUBLIC_API_URL=http://localhost:4001/api
npm install
npm run dev                  # http://localhost:3000
```

Make sure the backend API is running on port `4001` (`npm run dev:backend` from repo root).

## Production build

```bash
cd web
npm run build
npm run start
```

## PWA & AWS hosting notes

- Includes `public/manifest.json`, `public/sw.js` (registered in production), app icons in `public/icons/`, and an in-app install prompt banner (`InstallPrompt.js`).
- For free-tier testing on **AWS Amplify**: connect the repo, set the app root directory to `web`, and set the environment variable `NEXT_PUBLIC_API_URL` to your deployed backend URL (e.g., `https://api.example.com/api`).
- Ensure the backend allows your deployed web origin in `FRONTEND_ORIGIN`.
