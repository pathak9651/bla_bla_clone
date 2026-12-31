CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255),
  role VARCHAR(20) NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'driver', 'admin')),
  driver_approved BOOLEAN NOT NULL DEFAULT FALSE,
  phone VARCHAR(30),
  profile_image_data BYTEA,
  profile_image_mime_type VARCHAR(100),
  profile_image_name VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255);
ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'user';
ALTER TABLE users ADD COLUMN IF NOT EXISTS driver_approved BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(30);
ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_image_data BYTEA;
ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_image_mime_type VARCHAR(100);
ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_image_name VARCHAR(255);
CREATE TABLE IF NOT EXISTS password_reset_otps (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  otp_hash VARCHAR(128) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS password_reset_otps_user_idx
  ON password_reset_otps (user_id, created_at DESC);
UPDATE users SET driver_approved = TRUE WHERE role IN ('user', 'admin');
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
  CHECK (role IN ('user', 'driver', 'admin'));

CREATE TABLE IF NOT EXISTS driver_profiles (
  driver_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  vehicle_make VARCHAR(80),
  vehicle_model VARCHAR(80),
  vehicle_number VARCHAR(40),
  address VARCHAR(255),
  city VARCHAR(100),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS driver_documents (
  id SERIAL PRIMARY KEY,
  driver_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  document_type VARCHAR(30) NOT NULL
    CHECK (document_type IN ('profile_image', 'driving_license', 'vehicle_document', 'insurance_document')),
  original_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(255),
  document_data BYTEA,
  mime_type VARCHAR(100) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  rejection_reason VARCHAR(500),
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  UNIQUE (driver_id, document_type)
);

ALTER TABLE driver_documents ADD COLUMN IF NOT EXISTS document_data BYTEA;
ALTER TABLE driver_documents ALTER COLUMN stored_name DROP NOT NULL;

CREATE INDEX IF NOT EXISTS driver_documents_driver_idx
  ON driver_documents (driver_id, status);

CREATE TABLE IF NOT EXISTS rides (
  id SERIAL PRIMARY KEY,
  driver_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  origin VARCHAR(160) NOT NULL,
  destination VARCHAR(160) NOT NULL,
  departure_time TIMESTAMPTZ NOT NULL,
  available_seats INTEGER NOT NULL CHECK (available_seats >= 0),
  price NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  ride_type VARCHAR(20) NOT NULL DEFAULT 'vehicle'
    CHECK (ride_type IN ('vehicle', 'route_request')),
  status VARCHAR(20) NOT NULL DEFAULT 'available'
    CHECK (status IN ('available', 'full', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE rides DROP CONSTRAINT IF EXISTS rides_available_seats_check;
ALTER TABLE rides ADD CONSTRAINT rides_available_seats_check
  CHECK (available_seats >= 0);
ALTER TABLE rides ADD COLUMN IF NOT EXISTS ride_type VARCHAR(20) NOT NULL DEFAULT 'vehicle';
ALTER TABLE rides DROP CONSTRAINT IF EXISTS rides_ride_type_check;
ALTER TABLE rides ADD CONSTRAINT rides_ride_type_check
  CHECK (ride_type IN ('vehicle', 'route_request'));

CREATE INDEX IF NOT EXISTS rides_search_idx
  ON rides (departure_time, status);

CREATE TABLE IF NOT EXISTS ride_bookings (
  id SERIAL PRIMARY KEY,
  ride_id INTEGER NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
  passenger_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seats INTEGER NOT NULL DEFAULT 1 CHECK (seats > 0),
  status VARCHAR(20) NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested', 'confirmed', 'cancelled', 'completed')),
  booked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  confirmed_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

ALTER TABLE ride_bookings ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMPTZ;
ALTER TABLE ride_bookings ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;
ALTER TABLE ride_bookings ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;
ALTER TABLE ride_bookings DROP CONSTRAINT IF EXISTS ride_bookings_status_check;
UPDATE ride_bookings SET status = 'confirmed' WHERE status = 'booked';
ALTER TABLE ride_bookings ADD CONSTRAINT ride_bookings_status_check
  CHECK (status IN ('requested', 'confirmed', 'cancelled', 'completed'));
ALTER TABLE ride_bookings DROP CONSTRAINT IF EXISTS ride_bookings_ride_id_passenger_id_key;
CREATE UNIQUE INDEX IF NOT EXISTS ride_bookings_active_passenger_idx
  ON ride_bookings (ride_id, passenger_id)
  WHERE status IN ('requested', 'confirmed');

CREATE INDEX IF NOT EXISTS ride_bookings_passenger_idx
  ON ride_bookings (passenger_id, status);

CREATE TABLE IF NOT EXISTS ride_chat_rooms (
  id SERIAL PRIMARY KEY,
  ride_id INTEGER NOT NULL UNIQUE REFERENCES rides(id) ON DELETE CASCADE,
  created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ride_chat_members (
  room_id INTEGER NOT NULL REFERENCES ride_chat_rooms(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (room_id, user_id)
);

CREATE TABLE IF NOT EXISTS ride_chat_messages (
  id SERIAL PRIMARY KEY,
  room_id INTEGER NOT NULL REFERENCES ride_chat_rooms(id) ON DELETE CASCADE,
  sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message VARCHAR(2000) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ride_chat_messages_room_idx
  ON ride_chat_messages (room_id, created_at ASC, id ASC);

CREATE TABLE IF NOT EXISTS ride_audit_events (
  id SERIAL PRIMARY KEY,
  ride_id INTEGER REFERENCES rides(id) ON DELETE CASCADE,
  booking_id INTEGER REFERENCES ride_bookings(id) ON DELETE CASCADE,
  actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  event_type VARCHAR(40) NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ride_audit_events_created_idx
  ON ride_audit_events (created_at DESC);

CREATE TABLE IF NOT EXISTS driver_reviews (
  id SERIAL PRIMARY KEY,
  ride_id INTEGER NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
  booking_id INTEGER NOT NULL UNIQUE REFERENCES ride_bookings(id) ON DELETE CASCADE,
  driver_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  passenger_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS driver_reviews_driver_idx
  ON driver_reviews (driver_id);

CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  recipient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type VARCHAR(50) NOT NULL,
  title VARCHAR(160) NOT NULL,
  message VARCHAR(500) NOT NULL,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS notifications_recipient_idx
  ON notifications (recipient_id, created_at DESC);

CREATE TABLE IF NOT EXISTS chat_conversations (
  id SERIAL PRIMARY KEY,
  booking_id INTEGER NOT NULL UNIQUE REFERENCES ride_bookings(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id SERIAL PRIMARY KEY,
  conversation_id INTEGER NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
  sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NOT NULL CHECK (char_length(trim(message)) BETWEEN 1 AND 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS chat_messages_conversation_idx
  ON chat_messages (conversation_id, created_at ASC);

CREATE TABLE IF NOT EXISTS support_conversations (
  id SERIAL PRIMARY KEY,
  requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  admin_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS support_open_requester_idx
  ON support_conversations (requester_id) WHERE status = 'open';

CREATE TABLE IF NOT EXISTS support_messages (
  id SERIAL PRIMARY KEY,
  conversation_id INTEGER NOT NULL REFERENCES support_conversations(id) ON DELETE CASCADE,
  sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NOT NULL CHECK (char_length(trim(message)) BETWEEN 1 AND 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS support_messages_conversation_idx
  ON support_messages (conversation_id, created_at ASC);

ALTER TABLE driver_profiles ADD COLUMN IF NOT EXISTS vehicle_type VARCHAR(20) NOT NULL DEFAULT 'sedan';
ALTER TABLE driver_profiles DROP CONSTRAINT IF EXISTS driver_profiles_vehicle_type_check;
ALTER TABLE driver_profiles ADD CONSTRAINT driver_profiles_vehicle_type_check
  CHECK (vehicle_type IN ('bike', 'auto', 'sedan', 'suv'));
ALTER TABLE driver_profiles ADD COLUMN IF NOT EXISTS is_available BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE driver_profiles ADD COLUMN IF NOT EXISTS last_lat DOUBLE PRECISION;
ALTER TABLE driver_profiles ADD COLUMN IF NOT EXISTS last_lng DOUBLE PRECISION;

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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

ALTER TABLE users ADD COLUMN IF NOT EXISTS gender VARCHAR(24);
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_gender_check;
ALTER TABLE users ADD CONSTRAINT users_gender_check
  CHECK (gender IS NULL OR gender IN ('female', 'male', 'other', 'prefer_not_to_say'));
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_verified_at TIMESTAMPTZ;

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

ALTER TABLE scheduled_rides ADD COLUMN IF NOT EXISTS is_shared BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE scheduled_rides ADD COLUMN IF NOT EXISTS women_only BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE scheduled_rides ADD COLUMN IF NOT EXISTS max_riders INTEGER NOT NULL DEFAULT 4;
ALTER TABLE scheduled_rides ADD COLUMN IF NOT EXISTS recurrence_id INTEGER REFERENCES scheduled_ride_recurrences(id) ON DELETE SET NULL;
ALTER TABLE scheduled_rides ADD COLUMN IF NOT EXISTS backup_driver_id INTEGER REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE scheduled_rides ADD COLUMN IF NOT EXISTS reconfirm_due_at TIMESTAMPTZ;
ALTER TABLE scheduled_rides ADD COLUMN IF NOT EXISTS driver_reconfirmed_at TIMESTAMPTZ;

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
