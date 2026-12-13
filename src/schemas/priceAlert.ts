import { z } from "zod";
import { isKnownProviderModel } from "../data/providers";
import type { Workload } from "../types/workload";

export const stackModelSchema = z
  .object({
    provider: z.string().trim().min(1, "Choose a provider").max(64),
    modelId: z.string().trim().min(1, "Choose a model").max(128),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (!isKnownProviderModel(value.provider, value.modelId)) {
      ctx.addIssue({
        code: "custom",
        path: ["modelId"],
        message: `Unknown provider/model pair: ${value.provider}/${value.modelId}`,
      });
    }
  });

export type StackModelIdentifier = z.infer<typeof stackModelSchema>;

export const priceAlertClassifications = [
  "under_50",
  "already_efficient",
] as const;

export type PriceAlertClassification =
  (typeof priceAlertClassifications)[number];

export const priceAlertSignupRequestSchema = z
  .object({
    email: z
      .string({ error: "Enter your email address" })
      .trim()
      .email("Enter a valid email address")
      .max(254, "Email address is too long"),
    models: z
      .array(stackModelSchema)
      .min(1, "Include at least one model to monitor")
      .max(20, "Maximum 20 models per price-alert signup"),
    savingsClassification: z.enum(priceAlertClassifications),
    idempotencyKey: z
      .string()
      .trim()
      .min(8, "Invalid submission key")
      .max(128, "Invalid submission key"),
  })
  .strict();

export type PriceAlertSignupRequest = z.infer<
  typeof priceAlertSignupRequestSchema
>;

/**
 * Extracts and deterministically deduplicates the minimal model identifiers
 * (`provider` + `modelId`) from a workload list—excluding volumes, tokens,
 * workload names, and assumptions.
 */
export function canonicalizeStackModels(
  models: StackModelIdentifier[]
): StackModelIdentifier[] {
  const unique = new Map<string, StackModelIdentifier>();
  for (const item of models) {
    const provider = item.provider.trim();
    const modelId = item.modelId.trim();
    const key = `${provider.toLowerCase()}::${modelId.toLowerCase()}`;
    if (!unique.has(key)) {
      unique.set(key, { provider, modelId });
    }
  }
  return Array.from(unique.values()).sort((a, b) => {
    const provCmp = a.provider.localeCompare(b.provider);
    return provCmp !== 0 ? provCmp : a.modelId.localeCompare(b.modelId);
  });
}

export function extractUniqueStackModelsFromWorkloads(
  workloads: Workload[]
): StackModelIdentifier[] {
  return canonicalizeStackModels(
    workloads.map((w) => ({
      provider: w.provider,
      modelId: w.model,
    }))
  );
}
