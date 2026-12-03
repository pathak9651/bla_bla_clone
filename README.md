# Mobile REST API Starter

## Documentation

See the [documentation index](./docs/README.md) for architecture, setup, API,
database, workflows, operations, and contribution guidance.

Starter monorepo for:

- **Frontend:** React Native with Expo Go
- **Backend:** Node.js, Express.js, and REST API
- **Database:** PostgreSQL

## Project structure

```text
.
├── backend/
│   └── src/
│       ├── config/
│       ├── controllers/
│       ├── database/
│       ├── middleware/
│       ├── routes/
│       └── server.js
├── frontend/
│   ├── assets/
│   └── src/
│       ├── components/
│       ├── constants/
│       ├── navigation/
│       ├── screens/
│       └── services/
├── docker-compose.yml
└── package.json
```

## Getting started

### Prerequisites

- Node.js 20+
- npm 10+
- Docker Desktop (for PostgreSQL)
- Expo Go on a physical device, or an Android/iOS emulator

### Install

```bash
npm install
copy backend\.env.example backend\.env
copy frontend\.env.example frontend\.env
```

On macOS/Linux, use `cp` instead of `copy`.

### Start PostgreSQL

```bash
npm run db:up
```

The schema is loaded automatically the first time the database volume is created.
If PostgreSQL is installed locally instead of using Docker, initialize the
configured database and schema with:

```bash
npm run db:init
```

This command connects to the PostgreSQL maintenance database, creates the
database from `DATABASE_URL` if it does not exist, and applies the schema.

### Configure the admin account

Set the credentials in `backend/.env`:

```powershell
ADMIN_EMAIL=adminridego@gmail.com
ADMIN_PASSWORD=pass-Zxcv@12345
```

The backend automatically runs the idempotent admin seed before it starts
listening. The password is stored only as a bcrypt hash. Each restart updates
the existing admin account rather than creating a duplicate. The manual command
`npm run seed:admin --workspace backend` is also available.

### Start the backend

```bash
npm run dev:backend
```

The API listens on port `4001` on all network interfaces. On the development
computer, check `http://localhost:4001/api/health`.

### Start the Expo app

```bash
npm run dev:frontend
```

Scan the QR code with Expo Go. Do not use `localhost` for a physical device:
inside Expo Go, `localhost` means the phone itself. Set
`EXPO_PUBLIC_API_URL` in `frontend/.env` to the development computer's current
LAN IP, for example `http://<computer-lan-ip>:4001/api`, then restart Expo with:

```bash
npm run dev:frontend -- --clear
```

Use `http://10.0.2.2:4001/api` for an Android emulator or
`http://localhost:4001/api` for an iOS simulator. Ensure the phone and computer
are on the same Wi-Fi network and allow Node.js through the Windows firewall if
the request is still blocked.

### Map setup

The user Home screen uses OpenStreetMap tiles through `react-native-maps`.
No Google Maps API key is required. The app requests foreground location
permission and falls back to a default region when permission is denied.

OpenStreetMap tiles are provided by the public tile server for development.
Follow the OpenStreetMap tile usage policy before deploying the application at
scale, and use an appropriate tile provider or hosted service for production
traffic.

### Start both applications

```bash
npm run dev
```

## REST endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/health` | Service and database health |
| POST | `/api/auth/register` | Register a user and receive a JWT |
| POST | `/api/auth/login` | Authenticate and receive a JWT |
| GET | `/api/auth/me` | Get the authenticated user |
| GET | `/api/users` | List users (admin only) |
| POST | `/api/users` | Create a user |
| DELETE | `/api/users/:id` | Delete a user or driver (admin only) |
| PATCH | `/api/users/:id/driver-approval` | Approve a driver (admin only) |
| GET | `/api/users/driver-profile` | Get the signed-in driver's document submission status |
| POST | `/api/users/driver-profile` | Upload driver profile image, licence, vehicle, insurance, and details |
| GET | `/api/users/driver-documents` | List driver document submissions (admin only) |
| PATCH | `/api/users/driver-documents/:id/review` | Approve or reject an individual driver document |
| PATCH | `/api/users/:id/driver-documents/approve` | Approve a driver after all required documents are approved |
| GET | `/api/users/driver-documents/:id/file` | View a submitted driver document (admin only) |
| GET | `/api/users/driver-documents/:id/preview` | Return an authenticated Base64 document preview |
| GET | `/api/rides` | Search available future rides (authenticated) |
| GET | `/api/rides/mine` | List the signed-in user's scheduled rides and history |
| GET | `/api/rides/driver` | List the signed-in driver's rides and booking totals |
| GET | `/api/rides/driver/bookings` | List passenger booking requests for the signed-in driver |
| GET | `/api/rides/driver/verification` | Get driver verification progress |
| POST | `/api/rides/:id/book` | Submit a passenger booking request |
| PATCH | `/api/rides/bookings/:id/confirm` | Confirm a request and lock its seats (driver only) |
| PATCH | `/api/rides/bookings/:id/cancel` | Cancel a requested or confirmed booking before departure (passenger only) |
| PATCH | `/api/rides/bookings/:id/complete` | Mark a confirmed booking completed after departure (passenger only) |
| POST | `/api/rides/:id/review` | Rate a completed ride as a passenger |
| GET | `/api/users/ride-audit` | View booking and ride events (admin only) |
| GET | `/api/notifications` | List notifications for the signed-in user |
| PATCH | `/api/notifications/:id/read` | Mark one notification as read |
| PATCH | `/api/notifications/read-all` | Mark all notifications as read |
| POST | `/api/rides` | Create a ride (driver only) |

Driver verification starts at 40% after admin approval. The remaining score is
based on passenger reviews (up to 30%) and four admin-approved documents
(profile image, driving licence, vehicle document, and insurance document)
(up to 30%). Driver approval is blocked until all required documents are
submitted and approved.

New driver accounts start in a pending approval state. An administrator must
approve the driver from User Management before the driver can publish rides.
The driver can sign in while pending and will see the approval status in the
driver dashboard.

Booking requests do not consume seats until the driver confirms them. The
driver sees the passenger name, email, and phone number before confirmation.
After confirmation, seats are locked and the driver cannot cancel that booking.
Passengers may cancel before departure, mark their booking complete after
departure, and submit a driver review. All booking, completion, and review
events are available to administrators in the ride audit panel.

Ride search accepts optional query parameters:

```text
/api/rides?origin=Delhi&destination=Noida&date=2026-11-01&seats=1
```

Example:

```bash
curl -X POST http://localhost:4001/api/auth/login \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"adminridego@gmail.com\",\"password\":\"pass-Zxcv@12345\"}"
```

Use the returned token on protected routes:

```text
Authorization: Bearer <token>
```

The frontend exposes matching helpers in
`frontend/src/services/auth.js`. Store the returned token securely on the
device before calling protected API helpers.
