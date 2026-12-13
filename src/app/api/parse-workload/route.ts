import { NextResponse } from "next/server";
import { getAiProviderStatus } from "../../../lib/ai/extractor";
import { handleParseWorkloadPost } from "../../../lib/ai/parseWorkloadHandler";

export const maxDuration = 60;

export async function GET() {
  return NextResponse.json(getAiProviderStatus());
}

export async function POST(request: Request) {
  return handleParseWorkloadPost(request);
}
