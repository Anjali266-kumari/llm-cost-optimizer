import { z } from "zod";
import { qualityRequirements, taskTypes } from "./workload";

export const MAX_DESCRIPTION_LENGTH = 4000;

export const extractableFieldKeys = [
  "name",
  "provider",
  "model",
  "requestsPerMonth",
  "averageInputTokens",
  "averageOutputTokens",
  "taskType",
  "qualityRequirement",
  "repeatedPrefixPercentage",
  "batchEligiblePercentage",
] as const;

export type ExtractableFieldKey = (typeof extractableFieldKeys)[number];

export const parseWorkloadRequestSchema = z.object({
  description: z
    .string({ error: "Enter a workload description." })
    .trim()
    .min(1, "Enter a workload description to extract.")
    .max(
      MAX_DESCRIPTION_LENGTH,
      `Description must be ${MAX_DESCRIPTION_LENGTH} characters or fewer.`
    ),
});

export const extractedWorkloadCandidateSchema = z.object({
  name: z.string().nullable(),
  providerText: z.string().nullable(),
  modelText: z.string().nullable(),
  requestsPerMonth: z.number().int().positive().nullable(),
  averageInputTokens: z.number().int().min(0).nullable(),
  averageOutputTokens: z.number().int().min(0).nullable(),
  taskType: z.enum(taskTypes).nullable(),
  qualityRequirement: z.enum(qualityRequirements).nullable(),
  repeatedPrefixPercentage: z.number().min(0).max(100).nullable(),
  batchEligiblePercentage: z.number().min(0).max(100).nullable(),
  inferredFields: z.array(z.enum(extractableFieldKeys)),
  missingFields: z.array(z.enum(extractableFieldKeys)),
  notes: z.array(z.string()),
});

export type ExtractedWorkloadCandidate = z.infer<
  typeof extractedWorkloadCandidateSchema
>;

export const aiExtractionResponseSchema = z.object({
  workloads: z.array(extractedWorkloadCandidateSchema).max(10),
});

export type AiExtractionResponse = z.infer<typeof aiExtractionResponseSchema>;
