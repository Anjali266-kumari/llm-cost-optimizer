import { NextResponse } from "next/server";
import {
  getReportServiceStatus,
  handleCreateReportPost,
} from "../../../lib/reports/saveReportHandler";

export async function GET() {
  return NextResponse.json(getReportServiceStatus());
}

export async function POST(request: Request) {
  return handleCreateReportPost(request);
}
