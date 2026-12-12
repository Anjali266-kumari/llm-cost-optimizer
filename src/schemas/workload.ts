import { z } from "zod";
import { isKnownProviderModel } from "../data/providers";

export const taskTypes = [
  "chat",
  "classification",
  "summarization",
  "code_generation",
  "rag_qa",
  "agentic",
] as const;

export const qualityRequirements = [
  "frontier",
  "good_enough",
  "cheapest",
] as const;

export const workloadFieldsSchema = z.object({
  id: z.string().min(1),
  name: z.string().optional(),
  provider: z.string().min(1, "Choose a provider"),
  model: z.string().min(1, "Choose a model"),
  requestsPerMonth: z
    .number()
    .int("Use a whole number")
    .positive("Enter a number greater than 0"),
  averageInputTokens: z
    .number()
    .int("Use a whole number")
    .min(0, "Must be 0 or more"),
  averageOutputTokens: z
    .number()
    .int("Use a whole number")
    .min(0, "Must be 0 or more"),
  taskType: z.enum(taskTypes),
  qualityRequirement: z.enum(qualityRequirements),
  repeatedPrefixPercentage: z
    .number()
    .min(0, "Must be between 0 and 100")
    .max(100, "Must be between 0 and 100"),
  batchEligiblePercentage: z
    .number()
    .min(0, "Must be between 0 and 100")
    .max(100, "Must be between 0 and 100"),
  inferredFields: z.array(z.string()).optional(),
});

export const workloadSchema = workloadFieldsSchema.superRefine((value, ctx) => {
  if (!isKnownProviderModel(value.provider, value.model)) {
    ctx.addIssue({
      code: "custom",
      path: ["model"],
      message: "Choose a model for this provider",
    });
  }
});

export const workloadsSchema = z.array(workloadSchema);
