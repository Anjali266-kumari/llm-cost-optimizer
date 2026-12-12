import type { z } from "zod";
import type { workloadSchema } from "../schemas/workload";
export type TaskType = "chat" | "classification" | "summarization" | "code_generation" | "rag_qa" | "agentic";
export type QualityRequirement = "frontier" | "good_enough" | "cheapest";
export type Workload = z.infer<typeof workloadSchema>;