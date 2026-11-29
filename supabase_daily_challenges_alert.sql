-- Track when the live puzzle email alert was sent so cron/admin never double-send
ALTER TABLE public.daily_challenges
ADD COLUMN IF NOT EXISTS alert_sent_at timestamptz;
