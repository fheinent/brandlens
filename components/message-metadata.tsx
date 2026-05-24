import type { Message } from "@/lib/db";

export function MessageMetadata({ message }: { message: Message }) {
  const parts: string[] = [];
  if (message.cost != null) parts.push(`$${message.cost.toFixed(3)}`);
  if (message.duration_ms != null) parts.push(`${(message.duration_ms / 1000).toFixed(1)}s`);
  if (message.tools_used) {
    try {
      const arr = JSON.parse(message.tools_used) as string[];
      if (arr.length) parts.push(`${arr.length} tools`);
    } catch {
      // ignore malformed JSON
    }
  }
  if (message.tokens != null) parts.push(`${message.tokens.toLocaleString("en-US")} tokens`);
  if (parts.length === 0) return null;
  return <p className="px-1 text-[11px] text-muted-foreground">{parts.join(" · ")}</p>;
}
