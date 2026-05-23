import { NextResponse } from "next/server";
import { getReportByConversation } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const report = getReportByConversation(Number(id));
  if (!report) {
    return NextResponse.json({ error: "No report for this conversation" }, { status: 404 });
  }
  return NextResponse.json(report);
}
