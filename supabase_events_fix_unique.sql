-- Drop any unique constraint on the events table that prevents duplicate time slots.
-- Run this in your Supabase SQL Editor.

-- Try the most likely auto-generated constraint names (Postgres names them automatically):
ALTER TABLE public.events DROP CONSTRAINT IF EXISTS events_day_of_week_start_time_key;
ALTER TABLE public.events DROP CONSTRAINT IF EXISTS events_day_start_time_key;

-- If neither of those worked, run this to list all unique constraints on the events table,
-- then manually drop the one you see:
-- SELECT constraint_name FROM information_schema.table_constraints
-- WHERE table_name = 'events' AND constraint_type = 'UNIQUE';
