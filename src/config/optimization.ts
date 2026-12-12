import type { TaskType } from "../types/workload";

/**
 * Hypothetical Meterline committed-capacity discount used for this assignment.
 * Not a verified commercial offer.
 */
export const METERLINE_DISCOUNT_RATE = 0.2;

export interface RoutingAssumption {
  easyTrafficPercentage: number;
  reason: string;
}

export const routingAssumptions: Partial<Record<TaskType, RoutingAssumption>> = {
  classification: {
    easyTrafficPercentage: 70,
    reason:
      "Illustrative assumption: 70% of classification/extraction requests are routine and can route to a cheaper eligible model; validate this split on your own labeled evaluation set.",
  },
};

export const unsupportedRoutingReasons: Record<TaskType, string> = {
  chat: "No defensible routing split is assumed for chat because conversational quality and tone consistency depend on prompt complexity across turns.",
  classification:
    routingAssumptions.classification?.reason ??
    "No defensible routing split is assumed for classification.",
  summarization:
    "No defensible routing split is assumed for summarization because source difficulty and factual fidelity requirements vary widely without an observed difficulty signal.",
  code_generation:
    "No defensible routing split is assumed for code generation because subtle correctness regressions on mixed-complexity prompts carry high review cost.",
  rag_qa:
    "No defensible routing split is assumed for RAG / Q&A because grounding accuracy depends on retrieved context complexity and ambiguity.",
  agentic:
    "No defensible routing split is assumed for agentic / multi-step workflows because tool selection and state recovery errors compound across steps.",
};
