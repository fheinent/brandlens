import { NextResponse } from "next/server";
import { createConversation, listConversations } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json(listConversations());
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const title = typeof body.title === "string" && body.title.trim() ? body.title.trim() : "New chat";
  const conversation = createConversation(title);
  return NextResponse.json(conversation, { status: 201 });
}
