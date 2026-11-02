# Database

PostgreSQL schema is defined in
[backend/src/database/schema.sql](../backend/src/database/schema.sql).
Initialization is idempotent and can be run with `npm run db:init`.

## Tables

### `users`

Stores users, drivers, and admins. `role` controls authorization and
`driver_approved` controls whether a driver can publish rides.

### `driver_profiles`

Stores one driver's vehicle and address details. It is linked to `users` by
`driver_id` and is deleted with the user.

### `driver_documents`

Stores one row per required document type and driver. `document_data BYTEA`
contains the permanent file bytes. `status` is `pending`, `approved`, or
`rejected`.

### `rides`

Stores published rides. `available_seats` may be zero when `status = 'full'`.
New rides must still start with at least one seat through controller validation.

### `ride_bookings`

Stores passenger requests and state transitions:

```text
requested -> confirmed -> completed
requested -> cancelled
confirmed -> cancelled
```

An active partial unique index prevents duplicate requested/confirmed bookings
for one passenger and ride while allowing rebooking after cancellation.

### `ride_audit_events`

Stores booking, cancellation, confirmation, completion, and review events for
admin audit history.

### `driver_reviews`

Stores one review per booking with a rating from 1 to 5.

### `notifications`

Stores recipient-scoped notifications, read state, metadata, and timestamps.
Deleting a user cascades to that user's notifications.

## Relationships

```text
users
  ├── driver_profiles
  ├── driver_documents
  ├── rides
  ├── ride_bookings
  ├── driver_reviews
  └── notifications

rides
  ├── ride_bookings
  ├── ride_audit_events
  └── driver_reviews
```

## Migration practice

Add backward-compatible `ALTER TABLE ... IF NOT EXISTS` statements to
`schema.sql`, then run:

```powershell
npm run db:init
```

Avoid destructive migrations in development unless the data impact is
understood and backed up. Do not store document bytes or passwords in logs.
