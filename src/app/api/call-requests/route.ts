import { NextResponse } from "next/server";
import {
  getCallRequestServiceStatus,
  handleCreateCallRequestPost,
} from "../../../lib/callRequests/callRequestHandler";

export async function GET() {
  return NextResponse.json(getCallRequestServiceStatus());
}

export async function POST(request: Request) {
  return handleCreateCallRequestPost(request);
}
