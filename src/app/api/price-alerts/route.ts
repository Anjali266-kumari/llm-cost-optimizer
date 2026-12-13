import { NextResponse } from "next/server";
import {
  getPriceAlertServiceStatus,
  handleCreatePriceAlertPost,
} from "../../../lib/priceAlerts/priceAlertHandler";

export async function GET() {
  return NextResponse.json(getPriceAlertServiceStatus());
}

export async function POST(request: Request) {
  return handleCreatePriceAlertPost(request);
}
