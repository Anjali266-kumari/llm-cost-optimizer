import { z } from "zod";
import { expectedSnapshotSchema, reportIdSchema } from "./report";
import { workloadsSchema } from "./workload";

export const MAX_CALL_MESSAGE_LENGTH = 1000;

const optionalTrimmedText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be ${max} characters or fewer`)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined));

export const createCallRequestSchema = z
  .object({
    email: z
      .string({ error: "Enter your email address" })
      .trim()
      .email("Enter a valid email address")
      .max(254, "Email address is too long"),
    company: optionalTrimmedText("Company name", 120),
    role: optionalTrimmedText("Role", 120),
    message: optionalTrimmedText("Message", MAX_CALL_MESSAGE_LENGTH),
    workloads: workloadsSchema
      .min(1, "Include at least one valid workload")
      .max(20, "Maximum 20 workloads per request")
      .optional(),
    reportId: reportIdSchema.optional(),
    expectedSnapshot: expectedSnapshotSchema.optional(),
    idempotencyKey: z
      .string()
      .trim()
      .min(8, "Invalid submission key")
      .max(128, "Invalid submission key"),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (!value.workloads && !value.reportId) {
      ctx.addIssue({
        code: "custom",
        path: ["workloads"],
        message:
          "Include validated workloads or an existing saved report ID to verify eligibility.",
      });
    }
  });

export type CreateCallRequest = z.infer<typeof createCallRequestSchema>;
