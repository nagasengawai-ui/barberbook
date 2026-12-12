ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS booking_tracking_token_hash CHAR(64);

CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_tracking_token_hash
  ON bookings (booking_tracking_token_hash)
  WHERE booking_tracking_token_hash IS NOT NULL;
