const pool = require("./pool");

async function ensureScheduledSchema() {
  await pool.query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS gender VARCHAR(24);
    ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_verified_at TIMESTAMPTZ;

    ALTER TABLE driver_profiles ADD COLUMN IF NOT EXISTS vehicle_type VARCHAR(20) NOT NULL DEFAULT 'sedan';
    ALTER TABLE driver_profiles ADD COLUMN IF NOT EXISTS is_available BOOLEAN NOT NULL DEFAULT TRUE;
    ALTER TABLE driver_profiles ADD COLUMN IF NOT EXISTS last_lat DOUBLE PRECISION;
    ALTER TABLE driver_profiles ADD COLUMN IF NOT EXISTS last_lng DOUBLE PRECISION;

    CREATE TABLE IF NOT EXISTS scheduled_ride_recurrences (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      frequency VARCHAR(16) NOT NULL CHECK (frequency IN ('daily', 'weekly')),
      days_of_week INTEGER[] NOT NULL DEFAULT '{}',
      pickup_time_local VARCHAR(5) NOT NULL,
      timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
      template_payload JSONB NOT NULL,
      active_until DATE NOT NULL,
      status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'cancelled')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS scheduled_rides (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      driver_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      pickup_address VARCHAR(255) NOT NULL,
      pickup_lat DOUBLE PRECISION NOT NULL,
      pickup_lng DOUBLE PRECISION NOT NULL,
      dropoff_address VARCHAR(255) NOT NULL,
      dropoff_lat DOUBLE PRECISION NOT NULL,
      dropoff_lng DOUBLE PRECISION NOT NULL,
      scheduled_at TIMESTAMPTZ NOT NULL,
      timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
      vehicle_type VARCHAR(20) NOT NULL
        CHECK (vehicle_type IN ('bike', 'auto', 'sedan', 'suv')),
      distance_km NUMERIC(8, 2) NOT NULL CHECK (distance_km >= 0),
      duration_minutes INTEGER NOT NULL CHECK (duration_minutes >= 1),
      estimated_fare NUMERIC(10, 2) NOT NULL CHECK (estimated_fare >= 0),
      driver_instructions VARCHAR(500),
      status VARCHAR(30) NOT NULL DEFAULT 'scheduled'
        CHECK (status IN (
          'scheduled',
          'driver_assigned',
          'driver_confirmed',
          'driver_arriving',
          'in_progress',
          'completed',
          'cancelled'
        )),
      rejected_driver_ids INTEGER[] NOT NULL DEFAULT '{}',
      cancellation_reason VARCHAR(300),
      cancelled_by VARCHAR(20)
        CHECK (cancelled_by IN ('user', 'driver', 'admin', 'system')),
      reminder_sent_at TIMESTAMPTZ,
      driver_assigned_at TIMESTAMPTZ,
      driver_confirmed_at TIMESTAMPTZ,
      driver_arriving_at TIMESTAMPTZ,
      started_at TIMESTAMPTZ,
      completed_at TIMESTAMPTZ,
      cancelled_at TIMESTAMPTZ,
      reschedule_count INTEGER NOT NULL DEFAULT 0,
      is_shared BOOLEAN NOT NULL DEFAULT FALSE,
      women_only BOOLEAN NOT NULL DEFAULT FALSE,
      max_riders INTEGER NOT NULL DEFAULT 4,
      recurrence_id INTEGER REFERENCES scheduled_ride_recurrences(id) ON DELETE SET NULL,
      backup_driver_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      reconfirm_due_at TIMESTAMPTZ,
      driver_reconfirmed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    ALTER TABLE scheduled_rides ADD COLUMN IF NOT EXISTS is_shared BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE scheduled_rides ADD COLUMN IF NOT EXISTS women_only BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE scheduled_rides ADD COLUMN IF NOT EXISTS max_riders INTEGER NOT NULL DEFAULT 4;
    ALTER TABLE scheduled_rides ADD COLUMN IF NOT EXISTS recurrence_id INTEGER REFERENCES scheduled_ride_recurrences(id) ON DELETE SET NULL;
    ALTER TABLE scheduled_rides ADD COLUMN IF NOT EXISTS backup_driver_id INTEGER REFERENCES users(id) ON DELETE SET NULL;
    ALTER TABLE scheduled_rides ADD COLUMN IF NOT EXISTS reconfirm_due_at TIMESTAMPTZ;
    ALTER TABLE scheduled_rides ADD COLUMN IF NOT EXISTS driver_reconfirmed_at TIMESTAMPTZ;

    CREATE INDEX IF NOT EXISTS scheduled_rides_user_idx
      ON scheduled_rides (user_id, scheduled_at DESC);
    CREATE INDEX IF NOT EXISTS scheduled_rides_driver_idx
      ON scheduled_rides (driver_id, scheduled_at ASC);
    CREATE INDEX IF NOT EXISTS scheduled_rides_status_time_idx
      ON scheduled_rides (status, scheduled_at ASC);
    CREATE UNIQUE INDEX IF NOT EXISTS scheduled_rides_active_user_slot_idx
      ON scheduled_rides (user_id, scheduled_at)
      WHERE status NOT IN ('completed', 'cancelled');

    CREATE TABLE IF NOT EXISTS scheduled_ride_events (
      id SERIAL PRIMARY KEY,
      scheduled_ride_id INTEGER NOT NULL REFERENCES scheduled_rides(id) ON DELETE CASCADE,
      actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      event_type VARCHAR(40) NOT NULL,
      from_status VARCHAR(30),
      to_status VARCHAR(30),
      details JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS scheduled_ride_events_ride_idx
      ON scheduled_ride_events (scheduled_ride_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS scheduled_ride_members (
      id SERIAL PRIMARY KEY,
      scheduled_ride_id INTEGER NOT NULL REFERENCES scheduled_rides(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role VARCHAR(12) NOT NULL DEFAULT 'guest' CHECK (role IN ('host', 'guest')),
      pickup_address VARCHAR(255) NOT NULL,
      pickup_lat DOUBLE PRECISION NOT NULL,
      pickup_lng DOUBLE PRECISION NOT NULL,
      dropoff_address VARCHAR(255) NOT NULL,
      dropoff_lat DOUBLE PRECISION NOT NULL,
      dropoff_lng DOUBLE PRECISION NOT NULL,
      pickup_order INTEGER NOT NULL DEFAULT 1,
      dropoff_order INTEGER NOT NULL DEFAULT 1,
      distance_km NUMERIC(8, 2) NOT NULL DEFAULT 0,
      fare_share NUMERIC(10, 2) NOT NULL DEFAULT 0,
      cancellation_fee NUMERIC(10, 2) NOT NULL DEFAULT 0,
      boarding_otp VARCHAR(6) NOT NULL,
      boarded_at TIMESTAMPTZ,
      dropped_at TIMESTAMPTZ,
      status VARCHAR(24) NOT NULL DEFAULT 'pending_confirm'
        CHECK (status IN ('pending_confirm', 'confirmed', 'boarded', 'completed', 'cancelled', 'no_show')),
      payment_method VARCHAR(12) NOT NULL DEFAULT 'cash'
        CHECK (payment_method IN ('upi', 'card', 'cash')),
      payment_status VARCHAR(16) NOT NULL DEFAULT 'pending'
        CHECK (payment_status IN ('pending', 'paid', 'failed', 'refunded')),
      paid_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (scheduled_ride_id, user_id)
    );
    CREATE INDEX IF NOT EXISTS scheduled_ride_members_ride_idx
      ON scheduled_ride_members (scheduled_ride_id, pickup_order ASC);

    CREATE TABLE IF NOT EXISTS scheduled_ride_invites (
      id SERIAL PRIMARY KEY,
      scheduled_ride_id INTEGER NOT NULL REFERENCES scheduled_rides(id) ON DELETE CASCADE,
      code VARCHAR(24) NOT NULL UNIQUE,
      created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      max_riders INTEGER NOT NULL DEFAULT 4 CHECK (max_riders BETWEEN 2 AND 6),
      women_only BOOLEAN NOT NULL DEFAULT FALSE,
      expires_at TIMESTAMPTZ NOT NULL,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS driver_assignments (
      id SERIAL PRIMARY KEY,
      scheduled_ride_id INTEGER NOT NULL REFERENCES scheduled_rides(id) ON DELETE CASCADE,
      driver_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      assignment_role VARCHAR(12) NOT NULL CHECK (assignment_role IN ('primary', 'backup')),
      status VARCHAR(20) NOT NULL DEFAULT 'offered'
        CHECK (status IN ('offered', 'accepted', 'reconfirmed', 'declined', 'timed_out', 'cancelled')),
      reconfirm_due_at TIMESTAMPTZ,
      reconfirmed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS driver_assignments_ride_idx
      ON driver_assignments (scheduled_ride_id, assignment_role, created_at DESC);

    CREATE TABLE IF NOT EXISTS emergency_contacts (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name VARCHAR(120) NOT NULL,
      phone VARCHAR(30) NOT NULL,
      relationship VARCHAR(60),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS emergency_contacts_user_idx
      ON emergency_contacts (user_id);

    CREATE TABLE IF NOT EXISTS trip_share_links (
      id SERIAL PRIMARY KEY,
      scheduled_ride_id INTEGER NOT NULL REFERENCES scheduled_rides(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token VARCHAR(48) NOT NULL UNIQUE,
      expires_at TIMESTAMPTZ NOT NULL,
      active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS sos_alerts (
      id SERIAL PRIMARY KEY,
      scheduled_ride_id INTEGER REFERENCES scheduled_rides(id) ON DELETE SET NULL,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      lat DOUBLE PRECISION,
      lng DOUBLE PRECISION,
      note VARCHAR(300),
      status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'resolved')),
      resolved_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      resolved_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS sos_alerts_status_idx
      ON sos_alerts (status, created_at DESC);

    CREATE TABLE IF NOT EXISTS payments (
      id SERIAL PRIMARY KEY,
      scheduled_ride_id INTEGER NOT NULL REFERENCES scheduled_rides(id) ON DELETE CASCADE,
      member_id INTEGER REFERENCES scheduled_ride_members(id) ON DELETE SET NULL,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      amount NUMERIC(10, 2) NOT NULL CHECK (amount >= 0),
      method VARCHAR(12) NOT NULL CHECK (method IN ('upi', 'card', 'cash')),
      provider VARCHAR(30) NOT NULL DEFAULT 'manual',
      provider_ref VARCHAR(120),
      status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'refunded')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

module.exports = ensureScheduledSchema;
