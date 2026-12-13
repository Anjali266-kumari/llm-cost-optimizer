-- Meterline Supabase Postgres Migration 003
-- Creates private call_requests table for complete high-savings (> $1,000/mo) portfolios.
-- Separate from public.leads because high-savings callers do not need to publish a public report first,
-- and stores server-verified deterministic savings alongside private contact details.

CREATE TABLE IF NOT EXISTS public.call_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key TEXT NOT NULL UNIQUE,
  email_normalized TEXT NOT NULL,
  snapshot_fingerprint TEXT NOT NULL,
  report_id TEXT REFERENCES public.reports(id) ON DELETE SET NULL,
  company TEXT,
  role TEXT,
  message TEXT,
  estimated_current_monthly_cost NUMERIC(14, 2) NOT NULL CHECK (estimated_current_monthly_cost >= 0),
  estimated_optimized_monthly_cost NUMERIC(14, 2) NOT NULL CHECK (estimated_optimized_monthly_cost >= 0),
  estimated_monthly_savings NUMERIC(14, 2) NOT NULL CHECK (estimated_monthly_savings > 1000),
  estimated_annual_savings NUMERIC(14, 2) NOT NULL CHECK (estimated_annual_savings > 12000),
  workload_count INTEGER NOT NULL CHECK (workload_count BETWEEN 1 AND 20),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (email_normalized, snapshot_fingerprint)
);

CREATE INDEX IF NOT EXISTS call_requests_created_at_idx
  ON public.call_requests (created_at DESC);

ALTER TABLE public.call_requests ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.call_requests FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.call_requests TO service_role;

-- Atomic, idempotent call request upsert:
-- Retries matching either idempotency_key OR (email_normalized, snapshot_fingerprint)
-- return the existing request_id with is_duplicate = true.
CREATE OR REPLACE FUNCTION public.upsert_call_request(
  p_idempotency_key TEXT,
  p_email_normalized TEXT,
  p_snapshot_fingerprint TEXT,
  p_report_id TEXT,
  p_company TEXT,
  p_role TEXT,
  p_message TEXT,
  p_estimated_current_monthly_cost NUMERIC,
  p_estimated_optimized_monthly_cost NUMERIC,
  p_estimated_monthly_savings NUMERIC,
  p_estimated_annual_savings NUMERIC,
  p_workload_count INTEGER
)
RETURNS TABLE (
  request_id UUID,
  is_duplicate BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_existing_id UUID;
BEGIN
  SELECT c.id
  INTO v_existing_id
  FROM public.call_requests AS c
  WHERE c.idempotency_key = p_idempotency_key
     OR (
       c.email_normalized = p_email_normalized
       AND c.snapshot_fingerprint = p_snapshot_fingerprint
     )
  LIMIT 1;

  IF FOUND THEN
    RETURN QUERY SELECT v_existing_id, TRUE;
    RETURN;
  END IF;

  BEGIN
    INSERT INTO public.call_requests (
      idempotency_key,
      email_normalized,
      snapshot_fingerprint,
      report_id,
      company,
      role,
      message,
      estimated_current_monthly_cost,
      estimated_optimized_monthly_cost,
      estimated_monthly_savings,
      estimated_annual_savings,
      workload_count
    )
    VALUES (
      p_idempotency_key,
      p_email_normalized,
      p_snapshot_fingerprint,
      p_report_id,
      p_company,
      p_role,
      p_message,
      p_estimated_current_monthly_cost,
      p_estimated_optimized_monthly_cost,
      p_estimated_monthly_savings,
      p_estimated_annual_savings,
      p_workload_count
    )
    RETURNING id INTO v_existing_id;

    RETURN QUERY SELECT v_existing_id, FALSE;
    RETURN;
  EXCEPTION WHEN unique_violation THEN
    SELECT c.id
    INTO v_existing_id
    FROM public.call_requests AS c
    WHERE c.idempotency_key = p_idempotency_key
       OR (
         c.email_normalized = p_email_normalized
         AND c.snapshot_fingerprint = p_snapshot_fingerprint
       )
    LIMIT 1;

    RETURN QUERY SELECT v_existing_id, TRUE;
    RETURN;
  END;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.upsert_call_request(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC, NUMERIC, INTEGER
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.upsert_call_request(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC, NUMERIC, INTEGER
) TO service_role;
