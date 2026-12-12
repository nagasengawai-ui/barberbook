ALTER TABLE queue_entries
  ADD COLUMN IF NOT EXISTS booking_id UUID
  REFERENCES bookings(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_queue_entries_booking_id
  ON queue_entries(booking_id)
  WHERE booking_id IS NOT NULL;
