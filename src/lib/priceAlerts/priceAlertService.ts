import { createHash } from "node:crypto";
import {
  canonicalizeStackModels,
  type PriceAlertSignupRequest,
  type StackModelIdentifier,
} from "../../schemas/priceAlert";
import {
  callSupabaseRpc,
  isSupabaseConfigured,
  type SupabaseCallOptions,
} from "../supabase/server";

export function computeStackFingerprint(
  models: StackModelIdentifier[]
): string {
  const canonical = canonicalizeStackModels(models).map((item) => ({
    provider: item.provider.toLowerCase(),
    modelId: item.modelId.toLowerCase(),
  }));
  return createHash("sha256")
    .update(JSON.stringify(canonical))
    .digest("hex");
}

export type SavePriceAlertResult =
  | {
      ok: true;
      status: 200 | 201;
      signupId: string;
      isDuplicate: boolean;
      monitoredModelCount: number;
      automatedAlertsActive: false;
      message: string;
    }
  | {
      ok: false;
      status: 503;
      code: "storage_unavailable" | "save_failed";
      message: string;
    };

export async function savePriceAlertSignup(
  input: PriceAlertSignupRequest,
  options: SupabaseCallOptions = {}
): Promise<SavePriceAlertResult> {
  const hasDb = Boolean(options.config) || isSupabaseConfigured();
  if (!hasDb) {
    return {
      ok: false,
      status: 503,
      code: "storage_unavailable",
      message:
        "Price-alert signup is unavailable because Supabase storage is not configured on the server. No signup was saved.",
    };
  }

  const canonicalModels = canonicalizeStackModels(input.models);
  const stackFingerprint = computeStackFingerprint(canonicalModels);
  const emailNormalized = input.email.trim().toLowerCase();

  const rpcResult = await callSupabaseRpc<
    Array<{
      signup_id: string;
      is_duplicate: boolean;
    }>
  >(
    "upsert_price_alert_signup",
    {
      p_email_normalized: emailNormalized,
      p_stack_fingerprint: stackFingerprint,
      p_models: canonicalModels,
      p_savings_classification: input.savingsClassification,
      p_idempotency_key: input.idempotencyKey,
    },
    options
  );

  if (!rpcResult.ok || !Array.isArray(rpcResult.data) || !rpcResult.data[0]) {
    return {
      ok: false,
      status: 503,
      code: "save_failed",
      message:
        "We could not save your price-alert signup right now. Ensure the latest database migration has been applied and try again.",
    };
  }

  const saved = rpcResult.data[0];
  const isDuplicate = Boolean(saved.is_duplicate);

  return {
    ok: true,
    status: isDuplicate ? 200 : 201,
    signupId: String(saved.signup_id),
    isDuplicate,
    monitoredModelCount: canonicalModels.length,
    automatedAlertsActive: false,
    message: isDuplicate
      ? "You are already on the future price-alert list for these models. Automated price monitoring and email alerts are not active yet."
      : "Saved! You joined the future price-alert list for your stack models. Note: automated price monitoring and alert emails are not active yet.",
  };
}
