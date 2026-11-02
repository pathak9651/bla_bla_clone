# Operations and Troubleshooting

## Logs

The backend logs method, safe URL path, status, response time, and response
size. Query strings are intentionally excluded so search locations are not
logged.

Do not log:

- JWTs.
- Passwords.
- Document contents.
- Full uploaded file names when they contain personal information.

## Health check

```powershell
Invoke-WebRequest http://localhost:3000/api/health
```

The response should report a healthy API and connected database.

## Common issues

### The phone cannot reach the API

- Set `EXPO_PUBLIC_API_URL` to the computer's LAN IP.
- Confirm both devices are on the same network.
- Allow Node.js through Windows Firewall.
- Restart Expo after changing `.env`.

### AsyncStorage native module errors

Use the Expo-compatible package version installed by:

```powershell
npx expo install @react-native-async-storage/async-storage
npx expo start -c
```

### Multipart upload errors

- Use the Expo SDK 58-compatible client bundle.
- Do not manually set the multipart `Content-Type`; the native request must add its boundary.
- Confirm all four required fields and profile details are present.
- Check the 8 MB per-file limit.

### Document preview is unauthorized

Use the authenticated `/preview` endpoint. Native image URLs do not reliably
carry Bearer headers in Expo Go; the client fetches the JSON Base64 preview
instead.

### Booking confirmation fails at zero seats

Run the schema initializer. A full ride must allow `available_seats = 0`:

```powershell
npm run db:init
```

### Notifications do not appear

- Confirm the `notifications` table exists.
- Check the authenticated `GET /api/notifications` response.
- Review backend logs for notification delivery failures.
- Restart the backend after route or schema changes.

## Backups

Back up PostgreSQL before production migrations. Because driver documents are
stored in `BYTEA`, a database backup includes those documents.

Example:

```powershell
pg_dump "$env:DATABASE_URL" --format=custom --file=ridego.backup
```

Store backups securely and test restoration regularly.

## Production checklist

- Use HTTPS.
- Set a long random `JWT_SECRET`.
- Restrict `FRONTEND_ORIGIN`.
- Use a managed PostgreSQL instance with backups.
- Replace public development OpenStreetMap tiles with a production tile provider.
- Add rate limiting and monitoring.
- Run behind a process manager or container orchestrator.
