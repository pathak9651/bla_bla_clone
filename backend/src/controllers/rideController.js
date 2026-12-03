const pool = require("../database/pool");
const { queueAdminNotification, queueNotifications } = require("../services/notificationService");

function appendLocationConditions(conditions, values, column, searchText) {
  const searchSegments = searchText
    .split(",")
    .map((segment) => segment.trim())
    .filter((segment) => segment.length >= 2);

  if (!searchSegments.length) {
    return;
  }

  const segmentConditions = searchSegments.map((segment) => {
    values.push(`%${segment}%`);
    const placeholder = `$${values.length}`;
    return `(${column} ILIKE ${placeholder} OR ${placeholder} ILIKE '%' || ${column} || '%')`;
  });
  conditions.push(`(${segmentConditions.join(" OR ")})`);
}

async function listRides(request, response, next) {
  const { origin, destination, date, seats } = request.query;
  const values = [];
  const conditions = [
    "r.status = 'available'",
    "r.ride_type = 'vehicle'",
    "r.departure_time >= NOW()",
  ];

  if (origin && typeof origin === "string") {
    const originSearch = origin.trim();
    if (originSearch) {
      appendLocationConditions(conditions, values, "r.origin", originSearch);
    }
  }
  if (destination && typeof destination === "string") {
    const destinationSearch = destination.trim();
    if (destinationSearch) {
      appendLocationConditions(conditions, values, "r.destination", destinationSearch);
    }
  }
  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    values.push(date);
    conditions.push(`r.departure_time::date = $${values.length}::date`);
  } else if (date) {
    return response.status(400).json({ error: "date must use YYYY-MM-DD format" });
  }
  if (seats !== undefined) {
    const requestedSeats = Number(seats);
    if (!Number.isInteger(requestedSeats) || requestedSeats < 1) {
      return response.status(400).json({ error: "seats must be a positive integer" });
    }
    values.push(requestedSeats);
    conditions.push(`r.available_seats >= $${values.length}`);
  }

  try {
    const result = await pool.query(
      `SELECT r.id, r.origin, r.destination, r.departure_time,
              r.available_seats, r.price, r.status, r.created_at,
              r.ride_type,
              d.id AS driver_id, d.name AS driver_name,
              CASE WHEN d.role = 'user' THEN TRUE ELSE FALSE END AS user_posted,
              room.id AS chat_room_id
       FROM rides r
       JOIN users d ON d.id = r.driver_id
       LEFT JOIN ride_chat_rooms room ON room.ride_id = r.id
       WHERE ${conditions.join(" AND ")}
       ORDER BY r.departure_time ASC
       LIMIT 50`,
      values
    );
    return response.json({ data: result.rows });
  } catch (error) {
    return next(error);
  }
}

async function createRide(request, response, next) {
  const { origin, destination, departureTime, availableSeats, price } = request.body;
  const isRouteRequest = request.user.role === "user";
  const seats = isRouteRequest ? 0 : Number(availableSeats);
  const ridePrice = isRouteRequest ? 0 : (price === undefined ? 0 : Number(price));

  if (
    typeof origin !== "string" ||
    !origin.trim() ||
    typeof destination !== "string" ||
    !destination.trim() ||
    !departureTime ||
    (!isRouteRequest && (!Number.isInteger(seats) || seats < 1)) ||
    !Number.isFinite(ridePrice) ||
    ridePrice < 0 ||
    Number.isNaN(Date.parse(departureTime)) ||
    new Date(departureTime) <= new Date()
  ) {
    return response.status(400).json({
      error: isRouteRequest
        ? "origin, destination, and a future departureTime are required"
        : "origin, destination, future departureTime, availableSeats, and valid price are required",
    });
  }

  try {
    const result = await pool.query(
      `INSERT INTO rides
         (driver_id, origin, destination, departure_time, available_seats, price, ride_type)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, origin, destination, departure_time, available_seats, price, ride_type, status, created_at`,
      [
        request.user.sub,
        origin.trim(),
        destination.trim(),
        new Date(departureTime),
        seats,
        ridePrice,
        isRouteRequest ? "route_request" : "vehicle",
      ]
    );
    const ride = result.rows[0];
    if (isRouteRequest) {
      const room = await pool.query(
        `INSERT INTO ride_chat_rooms (ride_id, created_by)
         VALUES ($1, $2) RETURNING id`,
        [ride.id, request.user.sub]
      );
      await pool.query(
        `INSERT INTO ride_chat_members (room_id, user_id) VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [room.rows[0].id, request.user.sub]
      );
      ride.chat_room_id = room.rows[0].id;
      ride.user_posted = true;
    }
    return response.status(201).json({ data: ride });
  } catch (error) {
    return next(error);
  }
}

async function bookRide(request, response, next) {
  const rideId = Number(request.params.id);
  const seats = Number(request.body.seats || 1);
  if (!Number.isInteger(rideId) || rideId < 1 || !Number.isInteger(seats) || seats < 1) {
    return response.status(400).json({ error: "ride id and a positive seat count are required" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const rideResult = await client.query(
      `SELECT id, available_seats, status, driver_id
       FROM rides WHERE id = $1 AND ride_type = 'vehicle' FOR UPDATE`,
      [rideId]
    );
    const ride = rideResult.rows[0];
    if (!ride || ride.status !== "available") {
      await client.query("ROLLBACK");
      return response.status(404).json({ error: "Ride is no longer available" });
    }
    if (ride.driver_id === Number(request.user.sub)) {
      await client.query("ROLLBACK");
      return response.status(400).json({ error: "Drivers cannot book their own ride" });
    }
    if (ride.available_seats < seats) {
      await client.query("ROLLBACK");
      return response.status(409).json({ error: "Not enough seats available" });
    }

    const booking = await client.query(
      `INSERT INTO ride_bookings (ride_id, passenger_id, seats, status)
       VALUES ($1, $2, $3, 'requested')
       RETURNING id, ride_id, passenger_id, seats, status, booked_at`,
      [rideId, request.user.sub, seats]
    );
    await client.query(
      `INSERT INTO ride_audit_events (ride_id, booking_id, actor_id, event_type, details)
       VALUES ($1, $2, $3, 'booking_requested', $4)`,
      [rideId, booking.rows[0].id, request.user.sub, JSON.stringify({ seats })]
    );
    await client.query("COMMIT");
    queueNotifications(
      [request.user.sub, ride.driver_id],
      "booking_requested",
      "Booking request sent",
      `Your booking request for ${seats} seat${seats === 1 ? "" : "s"} was sent to the driver.`,
      { bookingId: booking.rows[0].id, rideId }
    );
    return response.status(201).json({ data: booking.rows[0] });
  } catch (error) {
    await client.query("ROLLBACK");
    if (error.code === "23505") {
      return response.status(409).json({ error: "You already booked this ride" });
    }
    return next(error);
  } finally {
    client.release();
  }
}

async function listMyRides(request, response, next) {
  try {
    const result = await pool.query(
      `SELECT b.id AS booking_id, b.seats AS booked_seats, b.status AS booking_status,
              b.booked_at, b.confirmed_at, b.cancelled_at, b.completed_at,
              r.id, r.origin, r.destination, r.departure_time, r.price, r.status,
              d.name AS driver_name, d.phone AS driver_phone
       FROM ride_bookings b
       JOIN rides r ON r.id = b.ride_id
       JOIN users d ON d.id = r.driver_id
       WHERE b.passenger_id = $1
       ORDER BY r.departure_time DESC`,
      [request.user.sub]
    );
    return response.json({ data: result.rows });
  } catch (error) {
    return next(error);
  }
}

async function listDriverBookings(request, response, next) {
  try {
    const result = await pool.query(
      `SELECT b.id AS booking_id, b.seats, b.status AS booking_status, b.booked_at,
              b.confirmed_at, r.id AS ride_id, r.origin, r.destination,
              r.departure_time, u.id AS passenger_id, u.name AS passenger_name,
              u.email AS passenger_email, u.phone AS passenger_phone
       FROM ride_bookings b
       JOIN rides r ON r.id = b.ride_id
       JOIN users u ON u.id = b.passenger_id
       WHERE r.driver_id = $1
       ORDER BY b.booked_at DESC`,
      [request.user.sub]
    );
    return response.json({ data: result.rows });
  } catch (error) {
    return next(error);
  }
}

async function confirmBooking(request, response, next) {
  const bookingId = Number(request.params.id);
  const seats = Number(request.body.seats);
  if (!Number.isInteger(bookingId) || bookingId < 1 || !Number.isInteger(seats) || seats < 1) {
    return response.status(400).json({ error: "booking id and a positive seat count are required" });
  }

  const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await client.query(
        `SELECT b.id, b.ride_id, b.passenger_id, b.seats, b.status, r.driver_id,
                r.origin, r.destination, r.available_seats, r.status AS ride_status
         FROM ride_bookings b JOIN rides r ON r.id = b.ride_id
         WHERE b.id = $1 FOR UPDATE`,
        [bookingId]
      );
      const booking = result.rows[0];
      if (!booking || booking.driver_id !== Number(request.user.sub)) {
        await client.query("ROLLBACK");
        return response.status(404).json({ error: "Booking request not found" });
      }
      if (booking.status !== "requested") {
        await client.query("ROLLBACK");
        return response.status(400).json({ error: "Booking is no longer pending" });
      }
      if (seats > booking.seats) {
        await client.query("ROLLBACK");
        return response.status(400).json({ error: "Locked seats cannot exceed the requested seats" });
      }
      if (booking.available_seats < seats) {
        await client.query("ROLLBACK");
        return response.status(409).json({ error: "Not enough seats remain" });
      }
      const updated = await client.query(
        `UPDATE ride_bookings
         SET status = 'confirmed', seats = $2, confirmed_at = NOW()
         WHERE id = $1
         RETURNING id, ride_id, seats, status, confirmed_at`,
        [bookingId, seats]
      );
      await client.query(
        `UPDATE rides SET available_seats = available_seats - $1,
         status = CASE WHEN available_seats - $1 = 0 THEN 'full' ELSE status END
         WHERE id = $2`,
        [seats, booking.ride_id]
      );
      await client.query(
        `INSERT INTO ride_audit_events (ride_id, booking_id, actor_id, event_type)
         VALUES ($1, $2, $3, 'booking_confirmed')`,
        [booking.ride_id, bookingId, request.user.sub]
      );
      await client.query("COMMIT");
      queueNotifications(
        [booking.passenger_id, booking.driver_id],
        "booking_confirmed",
        "Booking confirmed",
        `The driver confirmed ${seats} seat${seats === 1 ? "" : "s"} for ${booking.origin} to ${booking.destination}.`,
        { bookingId, rideId: booking.ride_id, seats }
      );
      queueAdminNotification(
        "booking_confirmed",
        "Booking confirmed",
        `A driver confirmed a booking for ${booking.origin} to ${booking.destination}.`,
        { bookingId, rideId: booking.ride_id, seats }
      );
      return response.json({ data: updated.rows[0] });
    } catch (error) {
      await client.query("ROLLBACK");
      return next(error);
    } finally {
      client.release();
    }
}

async function cancelBooking(request, response, next) {
  const bookingId = Number(request.params.id);
  const client = await pool.connect();
  try {
      await client.query("BEGIN");
      const bookingResult = await client.query(
        `SELECT b.id, b.ride_id, b.seats, b.status, r.driver_id,
                r.origin, r.destination, r.departure_time, r.status AS ride_status
         FROM ride_bookings b
         JOIN rides r ON r.id = b.ride_id
         WHERE b.id = $1 AND b.passenger_id = $2
         FOR UPDATE`,
        [bookingId, request.user.sub]
      );
      const booking = bookingResult.rows[0];
      if (
        !booking ||
        booking.departure_time <= new Date() ||
        !["requested", "confirmed"].includes(booking.status)
      ) {
        await client.query("ROLLBACK");
        return response.status(400).json({ error: "Booking cannot be cancelled now" });
      }

      const result = await client.query(
        `UPDATE ride_bookings
         SET status = 'cancelled', cancelled_at = NOW()
         WHERE id = $1
         RETURNING id, ride_id, status`,
        [bookingId]
      );
      if (booking.status === "confirmed") {
        await client.query(
          `UPDATE rides
           SET available_seats = available_seats + $1,
               status = CASE WHEN status = 'full' THEN 'available' ELSE status END
           WHERE id = $2`,
          [booking.seats, booking.ride_id]
        );
      }
      await client.query(
        `INSERT INTO ride_audit_events (ride_id, booking_id, actor_id, event_type)
         VALUES ($1, $2, $3, 'booking_cancelled')`,
        [booking.ride_id, bookingId, request.user.sub]
      );
      await client.query("COMMIT");
      queueNotifications(
        [request.user.sub, booking.driver_id],
        "booking_cancelled",
        "Booking cancelled",
        `A booking for ${booking.origin} to ${booking.destination} was cancelled.`,
        { bookingId, rideId: booking.ride_id }
      );
      queueAdminNotification(
        "booking_cancelled",
        "Booking cancelled",
        "A passenger cancelled a ride booking.",
        { bookingId, rideId: booking.ride_id }
      );
      return response.json({ data: result.rows[0] });
    } catch (error) {
      await client.query("ROLLBACK");
      return next(error);
    } finally {
      client.release();
    }
}

async function completeBooking(request, response, next) {
  const bookingId = Number(request.params.id);
  if (!Number.isInteger(bookingId) || bookingId < 1) {
    return response.status(400).json({ error: "valid booking id is required" });
  }
  try {
    const bookingResult = await pool.query(
      `SELECT b.id, b.ride_id, b.passenger_id, b.status, r.departure_time
       FROM ride_bookings b
       JOIN rides r ON r.id = b.ride_id
       WHERE b.id = $1 AND b.passenger_id = $2`,
      [bookingId, request.user.sub]
    );
    const booking = bookingResult.rows[0];
    if (!booking) {
      return response.status(404).json({ error: "Booking not found" });
    }
    if (booking.status === "completed") {
      return response.status(409).json({ error: "Ride is already completed" });
    }
    if (booking.status !== "confirmed") {
      return response.status(400).json({ error: "Only confirmed bookings can be completed" });
    }
    if (new Date(booking.departure_time) > new Date()) {
      return response.status(400).json({ error: "Ride cannot be completed before departure time" });
    }
    const result = await pool.query(
      `UPDATE ride_bookings
       SET status = 'completed', completed_at = NOW()
       WHERE id = $1 AND passenger_id = $2 AND status = 'confirmed'
       RETURNING id, ride_id, passenger_id`,
      [bookingId, request.user.sub]
    );
    if (!result.rowCount) {
      return response.status(409).json({ error: "Booking status changed; refresh your rides" });
    }
      await pool.query(
        `UPDATE rides SET status = 'completed'
         WHERE id = $1 AND NOT EXISTS (
           SELECT 1 FROM ride_bookings WHERE ride_id = $1 AND status = 'confirmed'
         )`,
        [result.rows[0].ride_id]
      );
      await pool.query(
        `INSERT INTO ride_audit_events (ride_id, booking_id, actor_id, event_type)
         VALUES ($1, $2, $3, 'ride_completed')`,
        [result.rows[0].ride_id, bookingId, request.user.sub]
      );
      const driver = await pool.query(
        "SELECT driver_id FROM rides WHERE id = $1",
        [result.rows[0].ride_id]
      );
      queueNotifications(
        [request.user.sub, driver.rows[0]?.driver_id],
        "ride_completed",
        "Ride completed",
        "The ride has been marked as completed. You can now submit or view the driver review.",
        { bookingId, rideId: result.rows[0].ride_id }
      );
      queueAdminNotification(
        "ride_completed",
        "Ride completed",
        "A passenger completed a ride.",
        { bookingId, rideId: result.rows[0].ride_id }
      );
      return response.json({ data: result.rows[0] });
  } catch (error) {
    return next(error);
  }
}

async function listDriverRides(request, response, next) {
  try {
    const result = await pool.query(
      `SELECT r.id, r.origin, r.destination, r.departure_time,
              r.available_seats, r.price, r.status, r.created_at,
              COUNT(b.id)::integer AS booking_count,
              COALESCE(SUM(b.seats), 0)::integer AS booked_seats
       FROM rides r
       LEFT JOIN ride_bookings b
         ON b.ride_id = r.id AND b.status = 'confirmed'
       WHERE r.driver_id = $1
       GROUP BY r.id
       ORDER BY r.departure_time DESC`,
      [request.user.sub]
    );
    return response.json({ data: result.rows });
  } catch (error) {
    return next(error);
  }
}

async function getDriverVerification(request, response, next) {
  try {
      const result = await pool.query(
        `SELECT u.driver_approved,
                COUNT(DISTINCT CASE WHEN r.status = 'completed' THEN r.id END)::integer AS completed_rides,
                COUNT(DISTINCT dr.id)::integer AS review_count,
                COUNT(DISTINCT CASE WHEN dd.status = 'approved' THEN dd.document_type END)::integer AS approved_documents,
                COALESCE(AVG(dr.rating), 0)::numeric(3, 2) AS average_rating
         FROM users u
         LEFT JOIN rides r ON r.driver_id = u.id
         LEFT JOIN driver_reviews dr ON dr.driver_id = u.id
         LEFT JOIN driver_documents dd ON dd.driver_id = u.id
         WHERE u.id = $1 AND u.role = 'driver'
         GROUP BY u.id`,
        [request.user.sub]
      );
    const stats = result.rows[0];
    if (!stats) {
      return response.status(404).json({ error: "driver account not found" });
    }

    const approvalPoints = stats.driver_approved ? 40 : 0;
    const reviewPoints = stats.review_count
      ? Math.min(30, (Number(stats.average_rating) / 5) * 30)
      : 0;
    const completedRides = Number(stats.completed_rides);
    const ridePoints =
      completedRides >= 5 ? 30 : completedRides >= 3 ? 20 : completedRides >= 1 ? 10 : 0;
    const documentPoints = Math.round((Number(stats.approved_documents) / 4) * 30);

    return response.json({
        data: {
          approved: stats.driver_approved,
          completedRides,
          reviewCount: Number(stats.review_count),
          averageRating: Number(stats.average_rating),
          approvalPoints,
          reviewPoints: Math.round(reviewPoints),
          ridePoints,
          documentPoints,
          submittedDocuments: Number(stats.approved_documents),
          verificationPercent: Math.round(approvalPoints + reviewPoints + documentPoints),
        },
    });
  } catch (error) {
    return next(error);
  }
}

async function reviewRide(request, response, next) {
  const rideId = Number(request.params.id);
  const rating = Number(request.body.rating);
  const comment = typeof request.body.comment === "string" ? request.body.comment.trim() : null;
  if (!Number.isInteger(rideId) || rideId < 1 || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    return response.status(400).json({ error: "ride id and a rating from 1 to 5 are required" });
  }
  try {
      const booking = await pool.query(
        `SELECT b.id, r.driver_id, r.origin, r.destination
         FROM ride_bookings b
         JOIN rides r ON r.id = b.ride_id
         WHERE b.ride_id = $1 AND b.passenger_id = $2
           AND b.status = 'completed' AND r.status = 'completed'`,
        [rideId, request.user.sub]
      );
    if (!booking.rows[0]) {
      return response.status(400).json({ error: "Only passengers of completed rides can review" });
    }
      const result = await pool.query(
        `INSERT INTO driver_reviews (ride_id, booking_id, driver_id, passenger_id, rating, comment)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, rating, comment, created_at`,
        [rideId, booking.rows[0].id, booking.rows[0].driver_id, request.user.sub, rating, comment]
      );
      await pool.query(
        `INSERT INTO ride_audit_events (ride_id, booking_id, actor_id, event_type, details)
         VALUES ($1, $2, $3, 'review_submitted', $4)`,
        [rideId, booking.rows[0].id, request.user.sub, JSON.stringify({ rating })]
      );
      queueNotifications(
        [booking.rows[0].driver_id],
        "review_submitted",
        "New driver review",
        `A passenger gave you a ${rating}/5 review.`,
        { rideId, bookingId: booking.rows[0].id, rating }
      );
      queueAdminNotification(
        "review_submitted",
        "New driver review",
        `A passenger submitted a ${rating}/5 driver review.`,
        { rideId, bookingId: booking.rows[0].id, rating }
      );
  return response.status(201).json({ data: result.rows[0] });
  } catch (error) {
  if (error.code === "23505") {
    return response.status(409).json({ error: "You already reviewed this ride" });
  }
  return next(error);
  }
}

module.exports = {
  bookRide,
  completeBooking,
  confirmBooking,
  cancelBooking,
  createRide,
  getDriverVerification,
  listDriverRides,
  listDriverBookings,
  listMyRides,
  listRides,
  reviewRide,
};
