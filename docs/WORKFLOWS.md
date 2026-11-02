# Product Workflows

## First launch

1. Animated RideGo welcome screen appears.
2. The app introduces RideGo.
3. The user selects English or Hindi.
4. The choice and onboarding completion are stored with AsyncStorage.
5. The authentication screen opens on later launches.

## User booking

1. User searches Indian locations, date, and seat count.
2. User submits a booking request.
3. The request remains `requested`; seats are not consumed.
4. User and driver receive notifications.
5. Driver reviews passenger details and requested seats.
6. Driver confirms an allocation from 1 through the requested amount.
7. The booking becomes `confirmed` and the ride's available seats decrease.
8. The passenger receives the confirmed allocation.
9. The passenger and driver can open the inbox and chat in real time while the
   booking is requested or confirmed.
10. After departure, the passenger marks the booking `completed`.
11. The passenger can submit one driver review.

## Driver verification

1. Driver registers and can sign in while pending.
2. Driver enters vehicle and address details.
3. Driver uploads profile image, driving licence, vehicle document, and insurance.
4. Files are stored in PostgreSQL, not the local filesystem.
5. Admin receives a submission notification.
6. Admin previews and approves or rejects each document.
7. All four documents must be approved before final driver approval.
8. Admin approves the driver account.
9. Driver receives an approval notification and can publish rides.

Verification score:

- 40% admin driver approval.
- Up to 30% rider reviews.
- Up to 30% approved documents.

## Notifications

Notifications are persisted for users, drivers, and admins. They are queued
after a successful state transition and can be opened from the bell icon.
Tapping a notification marks it read and navigates to the relevant dashboard:

- User ride notifications -> Rides.
- Driver approval -> Profile.
- Other driver notifications -> My rides.
- Admin document/driver events -> Users.
- Admin ride/review events -> Rides.

## Deletion

An admin can open a user or driver profile and delete it after confirmation.
The API rejects deleting the current admin account and does not expose admin
deletion through the endpoint. Related records are removed by PostgreSQL
foreign-key cascades where configured.
