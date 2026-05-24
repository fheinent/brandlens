import {
  addMessage,
  getConversation,
  getRecentMessages,
  saveReport,
  updateConversationSkill,
  updateConversationTitle,
} from "@/lib/db";
import { askAgent, inferSkill } from "@/lib/agent";

export const runtime = "nodejs";
export const maxDuration = 300;

interface AskBody {
  question: string;
  include_competitor?: boolean;
}

function extractFirstUrl(text: string): string | null {
  const match = text.match(/https?:\/\/[^\s)>]+|(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s)>]*)?/i);
  return match ? match[0] : null;
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const conversationId = Number(id);
  const conv = getConversation(conversationId);
  if (!conv) {
    return new Response(JSON.stringify({ error: "Conversation not found" }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  }

  const body = (await req.json().catch(() => ({}))) as AskBody;
  const question = (body.question ?? "").trim();
  const includeCompetitor = Boolean(body.include_competitor);

  if (!question) {
    return new Response(JSON.stringify({ error: "Empty question" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const skill = inferSkill(question, includeCompetitor);
  updateConversationSkill(conversationId, skill);

  // If this is the first user message, set the conversation title to the question (truncated)
  const existingMessages = getRecentMessages(conversationId, 1);
  if (existingMessages.length === 0) {
    const title = question.length > 60 ? `${question.slice(0, 60)}...` : question;
    updateConversationTitle(conversationId, title);
  }

  addMessage(conversationId, "user", question);

  const history = getRecentMessages(conversationId, 10)
    .filter((m) => m.role === "user" || m.role === "assistant")
    .slice(0, -1) // exclude the just-added user message; agent.ts will receive it via `question`
    .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: unknown) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
      };

      try {
        send({ type: "skill", skill });

        for await (const event of askAgent({ question, history, includeCompetitor })) {
          send(event);

          if (event.type === "done" && event.metadata) {
            const meta = event.metadata;
            addMessage(conversationId, "assistant", meta.text, {
              cost: meta.cost,
              duration_ms: meta.duration_ms,
              files_read: meta.files_read,
              tools_used: meta.tools_used,
              tokens: meta.tokens,
            });

            // If the answer contains a brand report, persist it.
            // Detection: contains "## 1." and "## 12." headers (section 13 only in competitor mode).
            if (
              skill !== "knowledge" &&
              /##\s*1\.\s+\S/.test(meta.text) &&
              /##\s*12\.\s+\S/.test(meta.text)
            ) {
              const url = extractFirstUrl(question) ?? "unknown";
              saveReport(conversationId, url, meta.text);
            }
          }
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unknown error";
        send({ type: "error", error: message });
      } finally {
        send({ type: "stream_end" });
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
