import { notFound } from "next/navigation";
import { getConversation, listMessages } from "@/lib/db";
import { ChatView } from "@/components/chat-view";

export const dynamic = "force-dynamic";

export default async function ChatPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const conversationId = Number(id);
  if (!Number.isFinite(conversationId)) notFound();

  const conv = getConversation(conversationId);
  if (!conv) notFound();

  const messages = listMessages(conv.id);

  return <ChatView conversation={conv} initialMessages={messages} />;
}
