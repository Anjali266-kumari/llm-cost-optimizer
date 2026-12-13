-- Meterline Supabase Postgres Migration 002
-- Creates private price-alert waitlist storage for lean / low-savings stacks.
-- Stores ONLY email + deduplicated provider/model IDs (never token volumes, prompts, or company info),
-- with RLS enabled, anon/authenticated access revoked, and idempotent service-role-only upsert RPC.

CREATE TABLE IF NOT EXISTS public.price_alert_signups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email_normalized TEXT NOT NULL,
  stack_fingerprint TEXT NOT NULL,
  models JSONB NOT NULL CHECK (
    jsonb_typeof(models) = 'array' AND
    jsonb_array_length(models) BETWEEN 1 AND 20
  ),
  savings_classification TEXT NOT NULL
    CHECK (savings_classification IN ('under_50', 'already_efficient')),
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (email_normalized, stack_fingerprint)
);

CREATE INDEX IF NOT EXISTS price_alert_signups_created_at_idx
  ON public.price_alert_signups (created_at DESC);

ALTER TABLE public.price_alert_signups ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.price_alert_signups FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.price_alert_signups TO service_role;

-- Atomic, idempotent signup upsert:
-- Retries matching either idempotency_key OR (email_normalized, stack_fingerprint)
-- return the existing signup ID with is_duplicate = true instead of creating duplicates.
CREATE OR REPLACE FUNCTION public.upsert_price_alert_signup(
  p_email_normalized TEXT,
  p_stack_fingerprint TEXT,
  p_models JSONB,
  p_savings_classification TEXT,
  p_idempotency_key TEXT
)
RETURNS TABLE (
  signup_id UUID,
  is_duplicate BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_existing_id UUID;
BEGIN
  SELECT s.id
  INTO v_existing_id
  FROM public.price_alert_signups AS s
  WHERE s.idempotency_key = p_idempotency_key
     OR (
       s.email_normalized = p_email_normalized
       AND s.stack_fingerprint = p_stack_fingerprint
     )
  LIMIT 1;

  IF FOUND THEN
    RETURN QUERY SELECT v_existing_id, TRUE;
    RETURN;
  END IF;

  BEGIN
    INSERT INTO public.price_alert_signups (
      email_normalized,
      stack_fingerprint,
      models,
      savings_classification,
      idempotency_key
    )
    VALUES (
      p_email_normalized,
      p_stack_fingerprint,
      p_models,
      p_savings_classification,
      p_idempotency_key
    )
    RETURNING id INTO v_existing_id;

    RETURN QUERY SELECT v_existing_id, FALSE;
    RETURN;
  EXCEPTION WHEN unique_violation THEN
    SELECT s.id
    INTO v_existing_id
    FROM public.price_alert_signups AS s
    WHERE s.idempotency_key = p_idempotency_key
       OR (
         s.email_normalized = p_email_normalized
         AND s.stack_fingerprint = p_stack_fingerprint
       )
    LIMIT 1;

    RETURN QUERY SELECT v_existing_id, TRUE;
    RETURN;
  END;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.upsert_price_alert_signup(TEXT, TEXT, JSONB, TEXT, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_price_alert_signup(TEXT, TEXT, JSONB, TEXT, TEXT)
  TO service_role;
