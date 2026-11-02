# Architecture

## Overview

RideGo is a small monorepo with a React Native mobile client, an Express REST
API, and PostgreSQL persistence.

```text
Expo React Native app
        |
        | HTTPS/HTTP REST + Bearer JWT
        v
Express API
  |       |       |
  |       |       +-- OpenStreetMap/Nominatim location suggestions
  |       +---------- PostgreSQL document bytes (BYTEA)
  +----------------- PostgreSQL users, rides, bookings, reviews, notifications
```

## Backend boundaries

- `src/routes` defines HTTP paths and role guards.
- `src/middleware` handles authentication, role authorization, uploads, and errors.
- `src/controllers` validates requests and coordinates database operations.
- `src/services` contains reusable cross-controller behavior such as notification delivery.
- `src/database` contains the PostgreSQL pool, schema, initialization, and admin seed.
- `src/config` loads environment configuration.

Every protected request must include:

```http
Authorization: Bearer <jwt>
```

The JWT contains the authenticated user identity and role. The API remains the
source of truth for authorization; the mobile client only controls presentation.

## Frontend boundaries

- `src/screens` contains role-specific screens and onboarding.
- `src/components` contains reusable UI such as notification and user-list components.
- `src/services` contains API and authentication clients.
- `src/constants` contains configuration, theme, and translations.

The frontend uses role-specific dashboards:

- User: search, booking, completion, review, and notification history.
- Driver: ride publishing, booking confirmation, verification, documents, and notifications.
- Admin: users, driver documents, approvals, audit events, and notifications.

## Data and security decisions

- Passwords are stored as bcrypt hashes.
- Sessions use JWTs.
- Driver documents are stored in PostgreSQL `BYTEA`; permanent files are not
  written to the backend filesystem.
- Document bytes are served only after authentication and ownership/admin checks.
- Notification reads are scoped to the authenticated recipient.
- Multer uses memory storage and enforces an 8 MB per-file limit.

## Request lifecycle

1. The client calls a REST helper in `frontend/src/services`.
2. Express authenticates and authorizes the request.
3. The controller validates input and performs a transaction where state must change atomically.
4. The controller returns the business result.
5. Notifications are queued after successful state changes and logged if delivery fails.
6. The client refreshes the relevant dashboard data.
