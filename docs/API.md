# REST API

The base URL is `/api`. Protected endpoints require a Bearer JWT.

## Authentication

### Register

```http
POST /auth/register
Content-Type: application/json
```

```json
{
  "name": "Asha",
  "email": "asha@example.com",
  "password": "a-strong-password",
  "role": "user",
  "phone": "9876543210"
}
```

`role` may be `user` or `driver`. New drivers are not approved.

### Login

```http
POST /auth/login
Content-Type: application/json
```

```json
{
  "email": "asha@example.com",
  "password": "a-strong-password"
}
```

The response contains a JWT and user object.

### Change password

```http
PATCH /auth/password
Authorization: Bearer <token>
Content-Type: application/json
```

```json
{
  "currentPassword": "current-password",
  "newPassword": "new-password-at-least-12-characters"
}
```

The current password must be correct and the new password must contain at
least 12 characters.

## Users and driver verification

| Method | Path | Access | Purpose |
|---|---|---|---|
| `GET` | `/users` | Admin | List users and document counts |
| `POST` | `/users` | Admin | Create a user |
| `DELETE` | `/users/:id` | Admin | Delete a user or driver, never an admin |
| `PATCH` | `/users/:id/driver-approval` | Admin | Approve a driver after required documents |
| `GET` | `/users/driver-profile` | Driver | Load own profile and document statuses |
| `POST` | `/users/driver-profile` | Driver | Multipart upload of profile and documents |
| `GET` | `/users/driver-documents` | Admin | List driver submissions |
| `PATCH` | `/users/driver-documents/:id/review` | Admin | Approve or reject a document |
| `PATCH` | `/users/:id/driver-documents/approve` | Admin | Final driver approval |
| `GET` | `/users/driver-documents/:id/file` | Owner/Admin | Return original document bytes |
| `GET` | `/users/driver-documents/:id/preview` | Owner/Admin | Return JSON Base64 preview data |
| `GET` | `/users/profile-picture` | Authenticated | Load the signed-in user's database-backed profile image |
| `POST` | `/users/profile-picture` | Authenticated | Permanently replace the signed-in user's profile image |

Required driver multipart fields:

- `profile_image`
- `driving_license`
- `vehicle_document`
- `insurance_document`
- `vehicleMake`
- `vehicleModel`
- `vehicleNumber`
- `address`
- `city`

Accepted file types are JPEG, PNG, and PDF. The maximum size is 8 MB per file.
Profile pictures accept JPEG, PNG, and WebP files up to 8 MB and are stored as
PostgreSQL `BYTEA` data. Driver profile uploads continue to be stored in
`driver_documents` and are synchronized to the user's permanent profile image.

## Rides and bookings

| Method | Path | Access | Purpose |
|---|---|---|---|
| `GET` | `/rides` | Authenticated | Search future available rides |
| `POST` | `/rides` | Driver | Publish a ride |
| `GET` | `/rides/mine` | Authenticated | Load passenger bookings |
| `GET` | `/rides/driver` | Driver | Load own rides |
| `GET` | `/rides/driver/bookings` | Driver | Load passenger requests |
| `GET` | `/rides/driver/verification` | Driver | Load verification score |
| `POST` | `/rides/:id/book` | Authenticated | Request seats |
| `PATCH` | `/rides/bookings/:id/confirm` | Driver | Confirm requested seats |
| `PATCH` | `/rides/bookings/:id/cancel` | Passenger | Cancel before departure |
| `PATCH` | `/rides/bookings/:id/complete` | Passenger | Complete after departure |
| `POST` | `/rides/:id/review` | Passenger | Review a completed ride |
| `GET` | `/users/ride-audit` | Admin | View ride audit events |

Booking requests do not reduce available seats. Confirmation locks the selected
seats. A fully booked ride has `available_seats = 0` and `status = "full"`.

Search query parameters:

```text
/rides?origin=Jamshedpur&destination=Ranchi&date=2026-11-01&seats=1
```

## Notifications

| Method | Path | Access | Purpose |
|---|---|---|---|
| `GET` | `/notifications` | Authenticated | List the recipient's latest notifications |
| `PATCH` | `/notifications/:id/read` | Recipient | Mark one notification read |
| `PATCH` | `/notifications/read-all` | Authenticated | Mark all own notifications read |

Notification data includes `type`, `title`, `message`, `data`, `read_at`, and
`created_at`.

## Ride chat

Chat is available between a passenger and the driver after a booking request
is created and remains available while the booking is `requested` or
`confirmed`. Every booking has one private conversation. Only the passenger
and driver attached to that booking can access it.

| Method | Path | Access | Purpose |
|---|---|---|---|
| `GET` | `/chat/conversations` | Authenticated participant | List active ride conversations |
| `GET` | `/chat/conversations/:id/messages` | Conversation participant | Load persisted messages |
| `POST` | `/chat/conversations/:id/messages` | Conversation participant | Send a message fallback |

The mobile app uses the authenticated Socket.IO connection for real-time
delivery. The Socket.IO server is available at the backend origin and accepts
the JWT as `auth.token`. Clients join a conversation with
`join_conversation`, send with `send_message`, and receive `new_message`.

## Admin support

Users and drivers can contact RideGo support from their profile. Each requester
has one open support conversation, and administrators can view and reply to
all support conversations.

| Method | Path | Access | Purpose |
|---|---|---|---|
| `GET` | `/support/conversations` | Authenticated | List the requester's thread or all threads for admins |
| `GET` | `/support/conversations/:id/messages` | Participant/Admin | Load support messages |
| `POST` | `/support/conversations/:id/messages` | Participant/Admin | Send a support message |

Support uses Socket.IO events `join_support`, `send_support_message`, and
`new_support_message` for real-time delivery.

## Response and errors

Successful business responses use:

```json
{ "data": {} }
```

Errors use:

```json
{ "error": "Readable error message" }
```

Common statuses:

- `400` invalid input or invalid state transition.
- `401` missing, invalid, or expired token.
- `403` insufficient role or document ownership.
- `404` resource not found.
- `409` duplicate booking or conflicting state.
- `500` unexpected server error.
