# Local Setup

## Prerequisites

- Node.js 20 or newer.
- npm 10 or newer.
- Docker Desktop, or a reachable PostgreSQL 14+ server.
- Expo Go on a physical device, or an Android/iOS emulator.

## Install

From `C:\Users\patha\bla_bla_clone`:

```powershell
npm install
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

Install workspace dependencies if the root install has not done so:

```powershell
npm install --workspace backend
npm install --workspace frontend
```

## Environment

Set `backend/.env`:

```dotenv
DATABASE_URL=postgres://postgres:postgres@localhost:5432/mobile_app
PORT=4001
JWT_SECRET=replace-with-a-long-random-secret
JWT_EXPIRES_IN=1d
FRONTEND_ORIGIN=*
ADMIN_EMAIL=adminridego@gmail.com
ADMIN_PASSWORD=replace-with-a-strong-password
```

For Neon, run `neon init` from the repository root to link a project. Neon
stores its connection variables in the root `.env.local`; the backend loads
that file before `backend/.env`, so the linked Neon `DATABASE_URL` takes
precedence while the other backend settings still come from `backend/.env`.
The generated `.env.local` is local-only and must not be committed. The initial
link uses the project's default branch, which may be production; create and
select a development branch before using the app for development if production
data should not be used.

Set `frontend/.env` to an address reachable from the device:

```dotenv
EXPO_PUBLIC_API_URL=http://192.168.1.10:4001/api
```

Use `http://10.0.2.2:4001/api` for an Android emulator and
`http://localhost:4001/api` for an iOS simulator. Do not use `localhost` on
a physical device.

## Database

With Docker:

```powershell
npm run db:up
```

With an existing PostgreSQL server:

```powershell
npm run db:init
```

`db:init` creates the configured database when necessary and applies the
idempotent schema. It is safe to run after schema changes.

## Run

Run the backend:

```powershell
npm run dev:backend
```

Run Expo:

```powershell
npm run dev:frontend
```

Clear the Metro cache after dependency or native-module changes:

```powershell
npx expo start -c
```

Check the API:

```powershell
Invoke-WebRequest http://localhost:4001/api/health
```

## Admin seed

The backend seeds or updates one admin account at startup when
`ADMIN_EMAIL` and `ADMIN_PASSWORD` are set. Passwords are bcrypt-hashed.
Never commit `.env` files or real credentials.
