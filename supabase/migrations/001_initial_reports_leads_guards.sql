-- Meterline Supabase Postgres Migration
-- Creates separate public report snapshots, private leads, durable IP rate limits,
-- and an atomic $5/day AI spend budget ledger with strict RLS and service-role-only access.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Public optimization report snapshots (NO email, company, role, or IP stored here)
CREATE TABLE IF NOT EXISTS public.reports (
  id TEXT PRIMARY KEY CHECK (id ~ '^[A-Za-z0-9_-]{16,64}$'),
  schema_version INTEGER NOT NULL DEFAULT 1,
  workloads JSONB NOT NULL,
  results JSONB NOT NULL,
  pricing_checked_at TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS reports_created_at_idx ON public.reports (created_at DESC);

-- 2. Private lead capture records (strictly isolated from public report reads)
CREATE TABLE IF NOT EXISTS public.leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key TEXT NOT NULL UNIQUE,
  report_id TEXT NOT NULL REFERENCES public.reports(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  company TEXT,
  role TEXT,
  monthly_spend_band TEXT,
  email_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (email_status IN ('pending', 'sent', 'failed', 'not_configured')),
  email_provider_id TEXT,
  email_error_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS leads_report_id_idx ON public.leads (report_id);

-- 3. Durable shared IP rate-limit buckets (stores hashed IP keys only, never raw IPs)
CREATE TABLE IF NOT EXISTS public.rate_limits (
  key TEXT PRIMARY KEY,
  window_start TIMESTAMPTZ NOT NULL,
  count INTEGER NOT NULL CHECK (count >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Durable atomic $5/day UTC AI spend ledger (in integer microdollars: $5.00 = 5,000,000)
CREATE TABLE IF NOT EXISTS public.ai_daily_budget (
  day_utc DATE PRIMARY KEY,
  reserved_microdollars BIGINT NOT NULL DEFAULT 0 CHECK (reserved_microdollars >= 0),
  request_count INTEGER NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enforce Row Level Security on every table and revoke all direct client access
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_daily_budget ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.reports, public.leads, public.rate_limits, public.ai_daily_budget FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.reports, public.leads, public.rate_limits, public.ai_daily_budget TO service_role;

-- Atomic IP rate-limit check & increment (lock-safe at exact max boundary)
CREATE OR REPLACE FUNCTION public.check_and_increment_rate_limit(
  p_key TEXT,
  p_window_seconds INTEGER,
  p_max_requests INTEGER
)
RETURNS TABLE (
  allowed BOOLEAN,
  current_count INTEGER,
  retry_after_seconds INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_window_start TIMESTAMPTZ;
  v_count INTEGER;
  v_elapsed INTEGER;
BEGIN
  IF p_window_seconds <= 0 OR p_max_requests <= 0 THEN
    RETURN QUERY SELECT FALSE, 0, 60;
    RETURN;
  END IF;

  LOOP
    SELECT rl.window_start, rl.count
    INTO v_window_start, v_count
    FROM public.rate_limits AS rl
    WHERE rl.key = p_key
    FOR UPDATE;

    IF NOT FOUND THEN
      BEGIN
        INSERT INTO public.rate_limits (key, window_start, count, updated_at)
        VALUES (p_key, v_now, 1, v_now);
        RETURN QUERY SELECT TRUE, 1, 0;
        RETURN;
      EXCEPTION WHEN unique_violation THEN
        -- Concurrent insert raced; retry loop with row lock
      END;
    ELSE
      v_elapsed := GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (v_now - v_window_start)))::INTEGER);
      IF v_elapsed >= p_window_seconds THEN
        UPDATE public.rate_limits
        SET window_start = v_now, count = 1, updated_at = v_now
        WHERE key = p_key;
        RETURN QUERY SELECT TRUE, 1, 0;
        RETURN;
      ELSIF v_count < p_max_requests THEN
        UPDATE public.rate_limits
        SET count = v_count + 1, updated_at = v_now
        WHERE key = p_key;
        RETURN QUERY SELECT TRUE, v_count + 1, 0;
        RETURN;
      ELSE
        RETURN QUERY SELECT FALSE, v_count, GREATEST(1, p_window_seconds - v_elapsed);
        RETURN;
      END IF;
    END IF;
  END LOOP;
END;
$$;

-- Atomic $5/day UTC AI spend budget reservation (fail closed if cap would be exceeded)
CREATE OR REPLACE FUNCTION public.reserve_ai_daily_budget(
  p_day_utc DATE,
  p_cost_microdollars BIGINT,
  p_cap_microdollars BIGINT
)
RETURNS TABLE (
  reserved BOOLEAN,
  total_reserved_microdollars BIGINT,
  remaining_microdollars BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_current BIGINT;
BEGIN
  IF p_cost_microdollars <= 0 OR p_cap_microdollars <= 0 OR p_cost_microdollars > p_cap_microdollars THEN
    RETURN QUERY SELECT FALSE, COALESCE((SELECT b.reserved_microdollars FROM public.ai_daily_budget AS b WHERE b.day_utc = p_day_utc), 0::BIGINT), 0::BIGINT;
    RETURN;
  END IF;

  LOOP
    SELECT b.reserved_microdollars
    INTO v_current
    FROM public.ai_daily_budget AS b
    WHERE b.day_utc = p_day_utc
    FOR UPDATE;

    IF NOT FOUND THEN
      BEGIN
        INSERT INTO public.ai_daily_budget (day_utc, reserved_microdollars, request_count, updated_at)
        VALUES (p_day_utc, p_cost_microdollars, 1, v_now);
        RETURN QUERY SELECT TRUE, p_cost_microdollars, (p_cap_microdollars - p_cost_microdollars);
        RETURN;
      EXCEPTION WHEN unique_violation THEN
        -- Concurrent first request of the day raced; retry under row lock
      END;
    ELSE
      IF v_current + p_cost_microdollars <= p_cap_microdollars THEN
        UPDATE public.ai_daily_budget
        SET
          reserved_microdollars = v_current + p_cost_microdollars,
          request_count = request_count + 1,
          updated_at = v_now
        WHERE day_utc = p_day_utc;
        RETURN QUERY SELECT TRUE, (v_current + p_cost_microdollars), (p_cap_microdollars - (v_current + p_cost_microdollars));
        RETURN;
      ELSE
        RETURN QUERY SELECT FALSE, v_current, GREATEST(0::BIGINT, p_cap_microdollars - v_current);
        RETURN;
      END IF;
    END IF;
  END LOOP;
END;
$$;

-- Atomic, idempotent report + lead creation (retries with same idempotency_key return existing report)
CREATE OR REPLACE FUNCTION public.create_report_and_lead_idempotent(
  p_report_id TEXT,
  p_schema_version INTEGER,
  p_workloads JSONB,
  p_results JSONB,
  p_pricing_checked_at TEXT,
  p_idempotency_key TEXT,
  p_email TEXT,
  p_company TEXT,
  p_role TEXT,
  p_monthly_spend_band TEXT
)
RETURNS TABLE (
  report_id TEXT,
  is_duplicate BOOLEAN,
  email_status TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_existing_report_id TEXT;
  v_existing_email_status TEXT;
BEGIN
  SELECT l.report_id, l.email_status
  INTO v_existing_report_id, v_existing_email_status
  FROM public.leads AS l
  WHERE l.idempotency_key = p_idempotency_key;

  IF FOUND THEN
    RETURN QUERY SELECT v_existing_report_id, TRUE, v_existing_email_status;
    RETURN;
  END IF;

  INSERT INTO public.reports (id, schema_version, workloads, results, pricing_checked_at)
  VALUES (p_report_id, p_schema_version, p_workloads, p_results, p_pricing_checked_at);

  BEGIN
    INSERT INTO public.leads (
      idempotency_key,
      report_id,
      email,
      company,
      role,
      monthly_spend_band,
      email_status
    )
    VALUES (
      p_idempotency_key,
      p_report_id,
      p_email,
      p_company,
      p_role,
      p_monthly_spend_band,
      'pending'
    );
  EXCEPTION WHEN unique_violation THEN
    DELETE FROM public.reports WHERE id = p_report_id;
    SELECT l.report_id, l.email_status
    INTO v_existing_report_id, v_existing_email_status
    FROM public.leads AS l
    WHERE l.idempotency_key = p_idempotency_key;
    RETURN QUERY SELECT v_existing_report_id, TRUE, v_existing_email_status;
    RETURN;
  END;

  RETURN QUERY SELECT p_report_id, FALSE, 'pending'::TEXT;
END;
$$;

-- Lock down RPC execution strictly to service_role
REVOKE EXECUTE ON FUNCTION public.check_and_increment_rate_limit(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_and_increment_rate_limit(TEXT, INTEGER, INTEGER) TO service_role;

REVOKE EXECUTE ON FUNCTION public.reserve_ai_daily_budget(DATE, BIGINT, BIGINT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_ai_daily_budget(DATE, BIGINT, BIGINT) TO service_role;

REVOKE EXECUTE ON FUNCTION public.create_report_and_lead_idempotent(TEXT, INTEGER, JSONB, JSONB, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_report_and_lead_idempotent(TEXT, INTEGER, JSONB, JSONB, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO service_role;
