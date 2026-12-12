import { z } from "zod";
import { workloadsSchema } from "./workload";

export const REPORT_SCHEMA_VERSION = 1 as const;

export const spendBands = [
  "under_500",
  "500_to_2000",
  "2000_to_10000",
  "over_10000",
  "prefer_not_to_say",
] as const;

export type SpendBand = (typeof spendBands)[number];

export const spendBandLabels: Record<SpendBand, string> = {
  under_500: "Under $500 / month",
  "500_to_2000": "$500 – $2,000 / month",
  "2000_to_10000": "$2,000 – $10,000 / month",
  over_10000: "Over $10,000 / month",
  prefer_not_to_say: "Prefer not to say",
};

export const reportIdSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{16,64}$/, "Invalid report identifier");

export function isValidReportId(id: string): boolean {
  return reportIdSchema.safeParse(id).success;
}

export const expectedSnapshotSchema = z.object({
  totalCurrentMonthlyCost: z.number().min(0),
  totalOptimizedMonthlyCost: z.number().min(0),
  pricedCount: z.number().int().min(0),
  unpricedCount: z.number().int().min(0),
});

export const createReportRequestSchema = z.object({
  email: z
    .string({ error: "Enter your email address" })
    .trim()
    .email("Enter a valid email address")
    .max(254, "Email address is too long"),
  company: z
    .string()
    .trim()
    .max(120, "Company name must be 120 characters or fewer")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  role: z
    .string()
    .trim()
    .max(120, "Role must be 120 characters or fewer")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  monthlySpendBand: z.enum(spendBands).optional(),
  workloads: workloadsSchema
    .min(1, "Include at least one valid workload")
    .max(20, "Maximum 20 workloads can be saved per report"),
  idempotencyKey: z
    .string()
    .trim()
    .min(8, "Invalid submission key")
    .max(128, "Invalid submission key"),
  expectedSnapshot: expectedSnapshotSchema.optional(),
});

export type CreateReportRequest = z.infer<typeof createReportRequestSchema>;

const leverSavingsSchema = z.object({
  modelSwitch: z.number(),
  caching: z.number(),
  batching: z.number(),
  routing: z.number(),
  meterline: z.number(),
});

const pricingSourceSchema = z.object({
  provider: z.string(),
  modelId: z.string(),
  sourceUrl: z.string(),
  checkedAt: z.string(),
});

const modelRecommendationSchema = z.object({
  provider: z.string(),
  modelId: z.string(),
  qualityTier: z.enum(["frontier", "strong", "economy"]),
  monthlyCost: z.number(),
  annualCost: z.number(),
  monthlySavingsVsCurrent: z.number(),
  savingsPercentage: z.number(),
  tradeoff: z.string(),
  conditions: z.string().optional(),
});

const workloadSuccessSchema = z.object({
  ok: z.literal(true),
  workloadId: z.string(),
  currentProvider: z.string(),
  currentModelId: z.string(),
  recommendedProvider: z.string(),
  recommendedModelId: z.string(),
  recommendationReason: z.string(),
  current: z.object({ monthlyCost: z.number(), annualCost: z.number() }),
  optimized: z.object({ monthlyCost: z.number(), annualCost: z.number() }),
  savings: z.object({
    monthly: z.number(),
    annual: z.number(),
    percentage: z.number(),
  }),
  leverSavings: leverSavingsSchema,
  topModelOptions: z.array(modelRecommendationSchema),
  routingDetails: z.object({
    applicable: z.boolean(),
    easyTrafficPercentage: z.number(),
    easyProvider: z.string().optional(),
    easyModelId: z.string().optional(),
  }),
  pricingSources: z.array(pricingSourceSchema),
  assumptions: z.array(z.string()),
  warnings: z.array(z.string()),
});

const workloadFailureSchema = z.object({
  ok: z.literal(false),
  workloadId: z.string(),
  warning: z.string(),
});

export const storedPortfolioResultSchema = z.object({
  workloads: z.array(z.union([workloadSuccessSchema, workloadFailureSchema])),
  totalCurrentMonthlyCost: z.number(),
  totalOptimizedMonthlyCost: z.number(),
  totalMonthlySavings: z.number(),
  totalAnnualSavings: z.number(),
  leverSavings: leverSavingsSchema,
  complete: z.boolean(),
  pricedCount: z.number().int().min(0),
  unpricedCount: z.number().int().min(0),
  warnings: z.array(z.string()),
});

/**
 * Strict public report record schema.
 * Deliberately rejects any unexpected PII fields (`email`, `company`, `role`)
 * if someone attempts to pass a lead-polluted record into public rendering.
 */
export const storedReportSchema = z
  .object({
    id: reportIdSchema,
    schemaVersion: z.literal(REPORT_SCHEMA_VERSION),
    workloads: workloadsSchema,
    results: storedPortfolioResultSchema,
    pricingCheckedAt: z.string().min(1),
    createdAt: z.string().min(1),
  })
  .strict();

export type StoredPublicReport = z.infer<typeof storedReportSchema>;
