import { NextResponse } from "next/server";
import { parseWorkloadRequestSchema } from "../../schemas/workloadExtraction";
import { extractWorkloadsWithProvider } from "./extractor";
import { matchProviderAndModel } from "./modelMatcher";
import type { ParsedExtractionCandidate } from "./reviewMapping";
import type { ExtractOptions } from "./types";

export async function handleParseWorkloadPost(
  request: Request,
  options: ExtractOptions = {}
): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsedRequest = parseWorkloadRequestSchema.safeParse(body);
  if (!parsedRequest.success) {
    const firstIssue = parsedRequest.error.issues[0];
    return NextResponse.json(
      {
        error:
          firstIssue?.message ?? "Please provide a valid workload description.",
      },
      { status: 400 }
    );
  }

  const extraction = await extractWorkloadsWithProvider(
    parsedRequest.data.description,
    options
  );

  if (!extraction.ok) {
    return NextResponse.json(
      {
        error: extraction.message,
        code: extraction.code,
      },
      { status: extraction.status }
    );
  }

  if (extraction.data.workloads.length === 0) {
    return NextResponse.json(
      {
        error:
          "We couldn't identify an LLM workload in that description. Add model/volume details or use manual entry.",
        code: "no_workloads",
      },
      { status: 422 }
    );
  }

  const candidates: ParsedExtractionCandidate[] = extraction.data.workloads.map(
    (extracted, index) => ({
      tempId: `candidate-${index + 1}-${crypto.randomUUID()}`,
      extracted,
      modelMatch: matchProviderAndModel(
        extracted.providerText,
        extracted.modelText
      ),
    })
  );

  return NextResponse.json({
    providerId: extraction.providerId,
    provider: extraction.provider,
    model: extraction.model,
    candidates,
  });
}
