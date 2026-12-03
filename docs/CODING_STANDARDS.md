# Coding Standards

These standards describe the patterns used in this repository and are intended
for contributors and coding agents. Prefer the established conventions in the
folder being changed over introducing new dependencies or patterns.

## General JavaScript style

- Use JavaScript; the backend uses CommonJS and the frontend uses ES modules.
- Use two spaces for indentation, double quotes for JavaScript strings, and
  semicolons at statement endings.
- Use `camelCase` for variables and functions, `PascalCase` for React components,
  and `UPPER_SNAKE_CASE` for constants that represent fixed configuration.
- Use descriptive names that explain the value or action, such as
  `requestedSeats`, `roomId`, and `loadRooms`.
- Prefer `const`; use `let` only when reassignment is needed. Avoid `var`.
- Keep functions and modules focused. Extract shared behavior into an existing
  service or component when more than one caller needs it.
- Use early returns for invalid input and guard conditions where that makes the
  main flow easier to follow.
- Add comments only to explain non-obvious intent, constraints, or business
  rules. Do not narrate self-explanatory code.

## Backend: Node.js and Express

- Keep files in their existing roles:
  - `src/routes` declares paths and middleware.
  - `src/controllers` validates requests, coordinates work, and forms responses.
  - `src/services` holds reusable business or cross-controller behavior.
  - `src/middleware` holds request-wide concerns such as authentication and
    error handling.
  - `src/database` holds PostgreSQL access and schema setup.
- Use CommonJS imports and exports (`require` and `module.exports`).
- Define asynchronous handlers with `async` functions. Catch errors from
  awaited database/service work and pass them to Express with `next(error)`.
  Do not hide unexpected errors behind empty catches or success-shaped defaults.
- Validate request bodies, path parameters, and query values before using them.
  Return a clear client error for invalid input; do not rely on database errors
  for ordinary validation.
- Use parameterized PostgreSQL queries (`$1`, `$2`, ...) for all values. Never
  interpolate user-controlled values into SQL.
- Keep database identifiers in `snake_case`; use readable, consistently aliased
  table names in multi-table queries.
- Return successful REST payloads using `{ data: ... }` and failures using
  `{ error: "..." }`, consistent with the existing API client.
- Put authentication and role checks in route middleware. The API, not the
  frontend, is authoritative for access control and ownership.
- Use a database transaction when a feature must update multiple records as one
  indivisible operation. Keep schema initialization/migrations safe to run more
  than once.
- Never log passwords, tokens, SMTP credentials, document contents, or other
  sensitive values. Use environment configuration for secrets; do not commit
  real values.

## Frontend: React Native and Expo

- Keep screen-level flows in `src/screens`, reusable UI in `src/components`,
  network calls in `src/services`, and shared configuration, translations, and
  theme values in `src/constants`.
- Use function components and React hooks. Keep state local to the component
  that owns the interaction unless existing shared state already serves it.
- Import React Native UI primitives from `react-native`; use
  `StyleSheet.create` for component styles.
- Reuse `theme` colors, spacing, and radii instead of adding arbitrary styling
  values when an existing theme value fits.
- Put REST requests in the appropriate API service module and reuse its
  authentication and response-parsing helpers. Components should not duplicate
  API URL construction or response parsing.
- For asynchronous UI actions, show a clear loading, empty, and error state as
  appropriate. Prevent duplicate submissions while a request is in progress,
  and give users a useful error rather than silently swallowing failures.
- Clean up subscriptions, timers, event listeners, and network requests in
  effect cleanup functions. Avoid stale state when handling realtime events.
- Preserve existing navigation, role-specific behavior, and accessibility
  patterns. Give icon-only buttons an accessibility label.
- Use Expo-compatible package versions. After adding or changing a native
  module, verify the Expo app export and document any required restart or
  configuration step.

## API and database changes

- Keep endpoint paths and route middleware in the route module; put request
  behavior in the controller and frontend calls in the corresponding service.
- Document new or changed endpoints in `docs/API.md`.
- For schema changes, update `backend/src/database/schema.sql` and the relevant
  idempotent database initialization/migration path. Update `docs/DATABASE.md`
  and any affected workflow documentation.
- Preserve existing response shapes and business rules unless the requested
  change explicitly requires changing them. Update all dependent callers when a
  response or contract must change.
- Use the existing API conventions for status codes, JSON response envelopes,
  authentication, and authorization.

## Validation

Run the smallest checks that cover the change. Available project commands
include:

```powershell
node --check backend\src\server.js
node --check backend\src\controllers\<changed-controller>.js
npm run db:init --workspace backend
Set-Location frontend
npx expo export --platform android
```

Run database initialization only when a schema or migration change needs it and
the configured database is available. The project does not define a dedicated
lint or test script in its package manifests; do not claim those checks passed
unless a suitable command is added or otherwise available. Documentation-only
changes do not require a build.
