# Contributing

See [CODING_STANDARDS.md](./CODING_STANDARDS.md) for the detailed language,
backend, frontend, API, database, and validation conventions.

## Code style

- Use descriptive names such as `requestedSeats`, `driverId`, and
  `notificationType`.
- Keep controllers focused on request validation and orchestration.
- Put reusable cross-cutting behavior in services or components.
- Prefer existing helpers over duplicate fetch, validation, or formatting logic.
- Add comments only for non-obvious intent or business rules.
- Never log credentials, JWTs, or document bytes.

## Backend changes

For a schema change:

1. Update `backend/src/database/schema.sql`.
2. Keep the migration idempotent.
3. Run `npm run db:init`.
4. Update [API.md](./API.md) and [DATABASE.md](./DATABASE.md).

For a new protected route:

1. Add the controller.
2. Add authentication and role middleware in the route.
3. Add a frontend service helper.
4. Add error handling for invalid input and unauthorized access.
5. Document the endpoint.

## Frontend changes

1. Reuse shared components and API helpers.
2. Preserve loading, empty, and error states.
3. Keep role-specific behavior in the appropriate dashboard.
4. Clear Metro cache after dependency or native-module changes.

## Validation

Backend syntax checks:

```powershell
node --check backend\src\server.js
node --check backend\src\controllers\rideController.js
```

Frontend export:

```powershell
Set-Location frontend
npx expo export --platform android
```

Documentation-only changes do not require a build, but endpoint and workflow
documentation should be checked against the route files before merging.
