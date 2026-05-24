"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Conversation } from "@/lib/db";

export function StartConversationButton({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  return (
    <button
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const res = await fetch("/api/conversations", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title: "New chat" }),
          });
          if (res.ok) {
            const conv: Conversation = await res.json();
            router.push(`/chat/${conv.id}`);
            router.refresh();
          }
        } finally {
          setBusy(false);
        }
      }}
      className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50 transition-opacity"
    >
      {busy ? "Creating…" : children}
    </button>
  );
}
