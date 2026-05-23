import { NextResponse } from "next/server";
import { getConversation, listMessages } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const conv = getConversation(Number(id));
  if (!conv) {
    return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
  }
  return NextResponse.json({
    conversation: conv,
    messages: listMessages(conv.id),
  });
}
