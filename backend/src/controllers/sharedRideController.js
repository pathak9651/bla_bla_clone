const pool = require("../database/pool");
const { queueNotifications } = require("../services/notificationService");
const { logEvent } = require("../services/scheduledRideService");
const {
  assignBackupDriver,
  generateBoardingOtp,
  generateInviteCode,
  materializeRecurrences,
  recalculateSharedSplit,
} = require("../services/sharedRideService");

function parseCoord(val, min, max) {
  const num = Number(val);
  return Number.isFinite(num) && num >= min && num <= max ? num : null;
}

function parsePositiveInt(val) {
  const num = Number(val);
  return Number.isInteger(num) && num > 0 ? num : null;
}

async function ensureHostMember(ride, client) {
  const existing = await client.query(
    "SELECT id FROM scheduled_ride_members WHERE scheduled_ride_id = $1 AND user_id = $2",
    [ride.id, ride.user_id]
  );
  if (existing.rowCount > 0) return existing.rows[0];
  const inserted = await client.query(
    `INSERT INTO scheduled_ride_members
       (scheduled_ride_id, user_id, role,
        pickup_address, pickup_lat, pickup_lng,
        dropoff_address, dropoff_lat, dropoff_lng,
        pickup_order, dropoff_order, distance_km, fare_share,
        boarding_otp, status)
     VALUES ($1,$2,'host',$3,$4,$5,$6,$7,$8,1,1,$9,$10,$11,'confirmed')
     RETURNING id`,
    [
      ride.id,
      ride.user_id,
      ride.pickup_address,
      ride.pickup_lat,
      ride.pickup_lng,
      ride.dropoff_address,
      ride.dropoff_lat,
      ride.dropoff_lng,
      ride.distance_km,
      ride.estimated_fare,
      generateBoardingOtp(),
    ]
  );
  return inserted.rows[0];
}

async function createInvite(request, response, next) {
  const rideId = parsePositiveInt(request.params.rideId);
  if (!rideId) {
    return response.status(400).json({ error: "Valid scheduled ride id is required" });
  }
  const maxRiders = Math.min(Math.max(Number(request.body?.maxRiders || 4), 2), 6);
  const womenOnly = Boolean(request.body?.womenOnly);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const rideResult = await client.query(
      "SELECT * FROM scheduled_rides WHERE id = $1 FOR UPDATE",
      [rideId]
    );
    const ride = rideResult.rows[0];
    if (!ride) {
      await client.query("ROLLBACK");
      return response.status(404).json({ error: "Scheduled ride not found" });
    }
    if (["completed", "cancelled", "in_progress"].includes(ride.status) || new Date(ride.scheduled_at) <= new Date()) {
      await client.query("ROLLBACK");
      return response.status(400).json({ error: "Invite links can only be created for upcoming scheduled rides" });
    }
    if (Number(ride.user_id) !== Number(request.user.sub) && request.user.role !== "admin") {
      await client.query("ROLLBACK");
      return response.status(403).json({ error: "Only the ride host can create an invite link" });
    }

    if (womenOnly) {
      const host = await client.query("SELECT gender FROM users WHERE id = $1", [ride.user_id]);
      if (host.rows[0]?.gender && host.rows[0].gender !== "female") {
        await client.query("ROLLBACK");
        return response.status(400).json({ error: "Women-only sharing requires a female profile" });
      }
    }

    await client.query(
      `UPDATE scheduled_rides
       SET is_shared = TRUE, women_only = $2, max_riders = $3, updated_at = NOW()
       WHERE id = $1`,
      [rideId, womenOnly, maxRiders]
    );
    await ensureHostMember(ride, client);

    const existingInvite = await client.query(
      `SELECT * FROM scheduled_ride_invites
       WHERE scheduled_ride_id = $1 AND is_active = TRUE AND expires_at > NOW()
       ORDER BY id DESC LIMIT 1`,
      [rideId]
    );

    let invite = existingInvite.rows[0];
    if (!invite) {
      const code = generateInviteCode();
      const created = await client.query(
        `INSERT INTO scheduled_ride_invites
           (scheduled_ride_id, code, created_by, max_riders, women_only, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [rideId, code, request.user.sub, maxRiders, womenOnly, ride.scheduled_at]
      );
      invite = created.rows[0];
    }

    await assignBackupDriver(rideId, client);
    await recalculateSharedSplit(rideId, client);
    await client.query("COMMIT");

    return response.status(201).json({
      data: {
        invite,
        joinPath: `/join/${invite.code}`,
      },
    });
  } catch (error) {
    await client.query("ROLLBACK");
    return next(error);
  } finally {
    client.release();
  }
}

async function getInvitePreview(request, response, next) {
  const code = String(request.params.code || "").trim().toUpperCase();
  if (!code) {
    return response.status(400).json({ error: "Invite code is required" });
  }
  try {
    const result = await pool.query(
      `SELECT i.code, i.max_riders, i.women_only, i.expires_at, i.is_active,
              sr.id AS scheduled_ride_id, sr.pickup_address, sr.dropoff_address,
              sr.scheduled_at, sr.vehicle_type, sr.estimated_fare, sr.status,
              u.name AS host_name,
              (SELECT COUNT(*)::integer FROM scheduled_ride_members m
               WHERE m.scheduled_ride_id = sr.id AND m.status NOT IN ('cancelled','no_show')) AS current_riders
       FROM scheduled_ride_invites i
       JOIN scheduled_rides sr ON sr.id = i.scheduled_ride_id
       JOIN users u ON u.id = sr.user_id
       WHERE i.code = $1`,
      [code]
    );
    const invite = result.rows[0];
    if (!invite || !invite.is_active || new Date(invite.expires_at) <= new Date()) {
      return response.status(404).json({ error: "Invite link is invalid or expired" });
    }
    return response.json({ data: invite });
  } catch (error) {
    return next(error);
  }
}

async function joinByInvite(request, response, next) {
  const code = String(request.params.code || "").trim().toUpperCase();
  const { pickupAddress, pickupLat, pickupLng, dropoffAddress, dropoffLat, dropoffLng } = request.body;
  const pLat = parseCoord(pickupLat, -90, 90);
  const pLng = parseCoord(pickupLng, -180, 180);
  const dLat = parseCoord(dropoffLat, -90, 90);
  const dLng = parseCoord(dropoffLng, -180, 180);

  if (!pickupAddress?.trim() || pLat === null || pLng === null || !dropoffAddress?.trim() || dLat === null || dLng === null) {
    return response.status(400).json({ error: "Valid pickup and drop-off addresses with coordinates are required" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const inviteRes = await client.query(
      `SELECT i.*, sr.user_id AS host_id, sr.status AS ride_status
       FROM scheduled_ride_invites i
       JOIN scheduled_rides sr ON sr.id = i.scheduled_ride_id
       WHERE i.code = $1 FOR UPDATE`,
      [code]
    );
    const invite = inviteRes.rows[0];
    if (!invite || !invite.is_active || new Date(invite.expires_at) <= new Date()) {
      await client.query("ROLLBACK");
      return response.status(404).json({ error: "Invite link is invalid or expired" });
    }
    if (["completed", "cancelled", "in_progress"].includes(invite.ride_status)) {
      await client.query("ROLLBACK");
      return response.status(400).json({ error: "This ride is no longer accepting riders" });
    }

    if (invite.women_only) {
      const userRes = await client.query("SELECT gender FROM users WHERE id = $1", [request.user.sub]);
      if (userRes.rows[0]?.gender !== "female") {
        await client.query("ROLLBACK");
        return response.status(403).json({
          error: "This is a women-only shared ride. Please set your gender to Female in Safety settings to join.",
        });
      }
    }

    const countRes = await client.query(
      `SELECT COUNT(*)::integer AS active_count
       FROM scheduled_ride_members
       WHERE scheduled_ride_id = $1 AND status NOT IN ('cancelled','no_show')`,
      [invite.scheduled_ride_id]
    );
    if (Number(countRes.rows[0].active_count) >= Number(invite.max_riders)) {
      await client.query("ROLLBACK");
      return response.status(409).json({ error: "This shared ride is already full" });
    }

    const otp = generateBoardingOtp();
    await client.query(
      `INSERT INTO scheduled_ride_members
         (scheduled_ride_id, user_id, role,
          pickup_address, pickup_lat, pickup_lng,
          dropoff_address, dropoff_lat, dropoff_lng,
          boarding_otp, status)
       VALUES ($1,$2,'guest',$3,$4,$5,$6,$7,$8,$9,'pending_confirm')`,
      [
        invite.scheduled_ride_id,
        request.user.sub,
        pickupAddress.trim().slice(0, 255),
        pLat,
        pLng,
        dropoffAddress.trim().slice(0, 255),
        dLat,
        dLng,
        otp,
      ]
    );

    const members = await recalculateSharedSplit(invite.scheduled_ride_id, client);
    await logEvent(client, invite.scheduled_ride_id, request.user.sub, "member_joined", null, null, {
      code,
    });
    await client.query("COMMIT");

    queueNotifications(
      [invite.host_id],
      "shared_member_joined",
      "A friend joined your shared ride",
      "Someone joined your scheduled ride. Updated fare shares are ready to review.",
      { scheduledRideId: invite.scheduled_ride_id }
    );

    return response.status(201).json({
      data: {
        scheduledRideId: invite.scheduled_ride_id,
        members,
      },
    });
  } catch (error) {
    await client.query("ROLLBACK");
    if (error.code === "23505") {
      return response.status(409).json({ error: "You have already joined this shared ride" });
    }
    return next(error);
  } finally {
    client.release();
  }
}

async function getSharedRideDetails(request, response, next) {
  const rideId = parsePositiveInt(request.params.rideId);
  if (!rideId) {
    return response.status(400).json({ error: "Valid scheduled ride id is required" });
  }
  try {
    const rideRes = await pool.query(
      `SELECT sr.*, d.name AS driver_name, bd.name AS backup_driver_name
       FROM scheduled_rides sr
       LEFT JOIN users d ON d.id = sr.driver_id
       LEFT JOIN users bd ON bd.id = sr.backup_driver_id
       WHERE sr.id = $1`,
      [rideId]
    );
    const ride = rideRes.rows[0];
    if (!ride) {
      return response.status(404).json({ error: "Scheduled ride not found" });
    }

    const membersRes = await pool.query(
      `SELECT m.*, u.name AS user_name, u.gender
       FROM scheduled_ride_members m
       JOIN users u ON u.id = m.user_id
       WHERE m.scheduled_ride_id = $1
       ORDER BY m.pickup_order ASC, m.id ASC`,
      [rideId]
    );
    const isHost = Number(ride.user_id) === Number(request.user.sub);
    const isDriver = Number(ride.driver_id) === Number(request.user.sub);
    const isMember = membersRes.rows.some((m) => Number(m.user_id) === Number(request.user.sub));
    const isAdmin = request.user.role === "admin";

    if (!isHost && !isDriver && !isMember && !isAdmin) {
      return response.status(403).json({ error: "Not authorized to view this shared ride" });
    }

    const sanitizedMembers = membersRes.rows.map((m) => ({
      ...m,
      boarding_otp: Number(m.user_id) === Number(request.user.sub) ? m.boarding_otp : undefined,
    }));

    const inviteRes = await pool.query(
      `SELECT code, max_riders, women_only, expires_at
       FROM scheduled_ride_invites
       WHERE scheduled_ride_id = $1 AND is_active = TRUE
       ORDER BY id DESC LIMIT 1`,
      [rideId]
    );

    return response.json({
      data: {
        ride,
        invite: inviteRes.rows[0] || null,
        members: sanitizedMembers,
      },
    });
  } catch (error) {
    return next(error);
  }
}

async function confirmMemberShare(request, response, next) {
  const rideId = parsePositiveInt(request.params.rideId);
  const memberId = parsePositiveInt(request.params.memberId);
  if (!rideId || !memberId) {
    return response.status(400).json({ error: "Valid scheduled ride id and member id are required" });
  }
  try {
    const updated = await pool.query(
      `UPDATE scheduled_ride_members
       SET status = 'confirmed', updated_at = NOW()
       WHERE id = $1 AND scheduled_ride_id = $2 AND user_id = $3 AND status = 'pending_confirm'
       RETURNING *`,
      [memberId, rideId, request.user.sub]
    );
    if (!updated.rowCount) {
      return response.status(404).json({ error: "Pending member share not found" });
    }
    return response.json({ data: updated.rows[0] });
  } catch (error) {
    return next(error);
  }
}

async function cancelMember(request, response, next) {
  const rideId = parsePositiveInt(request.params.rideId);
  const memberId = parsePositiveInt(request.params.memberId);
  if (!rideId || !memberId) {
    return response.status(400).json({ error: "Valid scheduled ride id and member id are required" });
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const target = await client.query(
      "SELECT * FROM scheduled_ride_members WHERE id = $1 AND scheduled_ride_id = $2 FOR UPDATE",
      [memberId, rideId]
    );
    const member = target.rows[0];
    if (!member) {
      await client.query("ROLLBACK");
      return response.status(404).json({ error: "Member not found" });
    }
    if (Number(member.user_id) !== Number(request.user.sub) && request.user.role !== "admin") {
      await client.query("ROLLBACK");
      return response.status(403).json({ error: "Not authorized to remove this member" });
    }
    await client.query(
      "UPDATE scheduled_ride_members SET status = 'cancelled', updated_at = NOW() WHERE id = $1",
      [memberId]
    );
    const members = await recalculateSharedSplit(rideId, client);
    await logEvent(client, rideId, request.user.sub, "member_cancelled", member.status, "cancelled", {
      memberId,
    });
    await client.query("COMMIT");

    return response.json({ data: { members } });
  } catch (error) {
    await client.query("ROLLBACK");
    return next(error);
  } finally {
    client.release();
  }
}

async function verifyMemberOtp(request, response, next) {
  const rideId = parsePositiveInt(request.params.rideId);
  const memberId = parsePositiveInt(request.params.memberId);
  if (!rideId || !memberId) {
    return response.status(400).json({ error: "Valid scheduled ride id and member id are required" });
  }
  const otp = String(request.body?.otp || "").trim();
  if (!/^\d{4,6}$/.test(otp)) {
    return response.status(400).json({ error: "Enter a valid boarding OTP" });
  }
  try {
    const rideRes = await pool.query("SELECT driver_id FROM scheduled_rides WHERE id = $1", [rideId]);
    if (!rideRes.rows[0] || Number(rideRes.rows[0].driver_id) !== Number(request.user.sub)) {
      return response.status(403).json({ error: "Only the assigned driver can verify boarding OTP" });
    }
    const memberRes = await pool.query(
      "SELECT * FROM scheduled_ride_members WHERE id = $1 AND scheduled_ride_id = $2",
      [memberId, rideId]
    );
    const member = memberRes.rows[0];
    if (!member) {
      return response.status(404).json({ error: "Rider not found" });
    }
    if (member.boarding_otp !== otp) {
      return response.status(400).json({ error: "Incorrect OTP. Please ask the rider again." });
    }
    const updated = await pool.query(
      `UPDATE scheduled_ride_members
       SET status = 'boarded', boarded_at = NOW(), updated_at = NOW()
       WHERE id = $1
       RETURNING id, user_id, status, boarded_at`,
      [memberId]
    );
    await logEvent(pool, rideId, request.user.sub, "member_boarded", member.status, "boarded", {
      memberId,
    });
    return response.json({ data: updated.rows[0] });
  } catch (error) {
    return next(error);
  }
}

async function markMemberNoShow(request, response, next) {
  const rideId = parsePositiveInt(request.params.rideId);
  const memberId = parsePositiveInt(request.params.memberId);
  if (!rideId || !memberId) {
    return response.status(400).json({ error: "Valid scheduled ride id and member id are required" });
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const rideRes = await client.query("SELECT driver_id FROM scheduled_rides WHERE id = $1", [rideId]);
    if (!rideRes.rows[0] || Number(rideRes.rows[0].driver_id) !== Number(request.user.sub)) {
      await client.query("ROLLBACK");
      return response.status(403).json({ error: "Only the assigned driver can mark a no-show" });
    }
    await client.query(
      `UPDATE scheduled_ride_members
       SET status = 'no_show', updated_at = NOW()
       WHERE id = $1 AND scheduled_ride_id = $2`,
      [memberId, rideId]
    );
    const members = await recalculateSharedSplit(rideId, client);
    await client.query("COMMIT");
    return response.json({ data: { members } });
  } catch (error) {
    await client.query("ROLLBACK");
    return next(error);
  } finally {
    client.release();
  }
}

async function payMemberShare(request, response, next) {
  const rideId = parsePositiveInt(request.params.rideId);
  const memberId = parsePositiveInt(request.params.memberId);
  if (!rideId || !memberId) {
    return response.status(400).json({ error: "Valid scheduled ride id and member id are required" });
  }
  const method = String(request.body?.method || "upi");
  if (!["upi", "card", "cash"].includes(method)) {
    return response.status(400).json({ error: "method must be upi, card, or cash" });
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const res = await client.query(
      "SELECT * FROM scheduled_ride_members WHERE id = $1 AND scheduled_ride_id = $2 FOR UPDATE",
      [memberId, rideId]
    );
    const member = res.rows[0];
    if (!member) {
      await client.query("ROLLBACK");
      return response.status(404).json({ error: "Member not found" });
    }
    if (Number(member.user_id) !== Number(request.user.sub) && request.user.role !== "admin") {
      await client.query("ROLLBACK");
      return response.status(403).json({ error: "You can only pay your own share" });
    }
    await client.query(
      `UPDATE scheduled_ride_members
       SET payment_method = $2, payment_status = 'paid', paid_at = NOW(), updated_at = NOW()
       WHERE id = $1`,
      [memberId, method]
    );
    const payment = await client.query(
      `INSERT INTO payments (scheduled_ride_id, member_id, user_id, amount, method, provider, status)
       VALUES ($1, $2, $3, $4, $5, 'manual', 'paid')
       RETURNING *`,
      [rideId, memberId, request.user.sub, member.fare_share, method]
    );
    await client.query("COMMIT");
    return response.status(201).json({ data: payment.rows[0] });
  } catch (error) {
    await client.query("ROLLBACK");
    return next(error);
  } finally {
    client.release();
  }
}

async function driverReconfirmRide(request, response, next) {
  const rideId = parsePositiveInt(request.params.rideId);
  if (!rideId) {
    return response.status(400).json({ error: "Valid scheduled ride id is required" });
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const updated = await client.query(
      `UPDATE scheduled_rides
       SET driver_reconfirmed_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND driver_id = $2 AND status = 'driver_confirmed'
       RETURNING *`,
      [rideId, request.user.sub]
    );
    if (!updated.rowCount) {
      await client.query("ROLLBACK");
      return response.status(404).json({ error: "Confirmed ride not found for driver reconfirmation" });
    }
    const backup = await assignBackupDriver(rideId, client);
    await logEvent(client, rideId, request.user.sub, "driver_reconfirmed", "driver_confirmed", "driver_confirmed", {
      backupDriverId: backup?.id || null,
    });
    await client.query("COMMIT");

    queueNotifications(
      [updated.rows[0].user_id],
      "scheduled_driver_reconfirmed",
      "Driver reconfirmed your ride",
      "Your driver has reconfirmed and is ready for your upcoming pickup.",
      { scheduledRideId: rideId }
    );
    return response.json({ data: { ride: updated.rows[0], backupAssigned: Boolean(backup) } });
  } catch (error) {
    await client.query("ROLLBACK");
    return next(error);
  } finally {
    client.release();
  }
}

async function createRecurrence(request, response, next) {
  const { frequency, daysOfWeek = [], pickupTimeLocal, activeUntil, templatePayload } = request.body || {};
  if (
    !["daily", "weekly"].includes(frequency) ||
    !/^\d{2}:\d{2}$/.test(pickupTimeLocal || "") ||
    !/^\d{4}-\d{2}-\d{2}$/.test(activeUntil || "")
  ) {
    return response.status(400).json({ error: "frequency, pickupTimeLocal (HH:MM), and activeUntil (YYYY-MM-DD) are required" });
  }
  const validDays = Array.isArray(daysOfWeek)
    ? daysOfWeek.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    : [];
  try {
    const created = await pool.query(
      `INSERT INTO scheduled_ride_recurrences
         (user_id, frequency, days_of_week, pickup_time_local, template_payload, active_until)
       VALUES ($1,$2,$3::integer[],$4,$5::jsonb,$6::date)
       RETURNING *`,
      [request.user.sub, frequency, validDays, pickupTimeLocal, JSON.stringify(templatePayload || {}), activeUntil]
    );
    await materializeRecurrences();
    return response.status(201).json({ data: created.rows[0] });
  } catch (error) {
    return next(error);
  }
}

async function listRecurrences(request, response, next) {
  try {
    const result = await pool.query(
      "SELECT * FROM scheduled_ride_recurrences WHERE user_id = $1 ORDER BY created_at DESC",
      [request.user.sub]
    );
    return response.json({ data: result.rows });
  } catch (error) {
    return next(error);
  }
}

async function cancelRecurrence(request, response, next) {
  const id = parsePositiveInt(request.params.id);
  if (!id) {
    return response.status(400).json({ error: "Valid recurrence id is required" });
  }
  try {
    const updated = await pool.query(
      "UPDATE scheduled_ride_recurrences SET status = 'cancelled' WHERE id = $1 AND user_id = $2 RETURNING *",
      [id, request.user.sub]
    );
    if (!updated.rowCount) {
      return response.status(404).json({ error: "Recurring schedule not found" });
    }
    return response.json({ data: updated.rows[0] });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  cancelMember,
  cancelRecurrence,
  confirmMemberShare,
  createInvite,
  createRecurrence,
  driverReconfirmRide,
  getInvitePreview,
  getSharedRideDetails,
  joinByInvite,
  listRecurrences,
  markMemberNoShow,
  payMemberShare,
  verifyMemberOtp,
};
