"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { SkillTag } from "./skill-tag";
import type { Conversation } from "@/lib/db";

const KB_LABELS: Record<string, string> = {
  "01-positioning-ries-trout.md": "Positioning — Ries & Trout",
  "02-aaker.md": "Building Strong Brands — Aaker",
  "03-blue-ocean.md": "Blue Ocean Strategy — Kim & Mauborgne",
  "04-jtbd-ulwick.md": "Jobs to be Done — Ulwick",
  "05-storybrand-miller.md": "StoryBrand — Donald Miller",
  "06-obviously-awesome.md": "Obviously Awesome — April Dunford",
  "07-brand-gap.md": "The Brand Gap — Marty Neumeier",
  "08-crossing-chasm.md": "Crossing the Chasm — Geoffrey Moore",
};

export function Sidebar() {
  const router = useRouter();
  const pathname = usePathname();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [files, setFiles] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  const refresh = useCallback(async () => {
    const [convsRes, filesRes] = await Promise.all([
      fetch("/api/conversations", { cache: "no-store" }),
      fetch("/api/files", { cache: "no-store" }),
    ]);
    if (convsRes.ok) setConversations(await convsRes.json());
    if (filesRes.ok) setFiles(await filesRes.json());
  }, []);

  useEffect(() => {
    refresh();
    const handler = () => refresh();
    window.addEventListener("brandlens:conv-updated", handler);
    return () => window.removeEventListener("brandlens:conv-updated", handler);
  }, [refresh, pathname]);

  const handleCreate = async () => {
    if (creating) return;
    setCreating(true);
    try {
      const res = await fetch("/api/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "New chat" }),
      });
      if (res.ok) {
        const conv: Conversation = await res.json();
        router.push(`/chat/${conv.id}`);
      }
    } finally {
      setCreating(false);
    }
  };

  const activeId = (() => {
    const m = pathname?.match(/^\/chat\/(\d+)/);
    return m ? Number(m[1]) : null;
  })();

  return (
    <div className="flex h-full flex-col">
      <div className="px-4 pt-5 pb-4">
        <Link href="/" className="block">
          <h1
            className="text-[22px] leading-none font-medium tracking-tight"
            style={{ fontFamily: "var(--font-serif)" }}
          >
            BrandLens
          </h1>
        </Link>
        <button
          onClick={handleCreate}
          disabled={creating}
          className="mt-4 w-full rounded-md border border-border bg-card px-3 py-2 text-left text-sm hover:bg-sidebar-accent disabled:opacity-50 transition-colors"
        >
          {creating ? "Creating…" : "+ New conversation"}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-2">
        <div className="px-2 pb-1 pt-1 text-[10px] uppercase tracking-wide text-muted-foreground">
          Conversations
        </div>
        {conversations.length === 0 ? (
          <p className="px-2 py-2 text-xs text-muted-foreground">No conversations yet.</p>
        ) : (
          <ul className="space-y-0.5">
            {conversations.map((c) => {
              const active = c.id === activeId;
              return (
                <li key={c.id}>
                  <Link
                    href={`/chat/${c.id}`}
                    className={`flex items-start gap-2 rounded-md px-2 py-1.5 text-sm transition-colors ${
                      active
                        ? "bg-sidebar-accent text-sidebar-accent-foreground"
                        : "hover:bg-sidebar-accent/60"
                    }`}
                  >
                    <span className="flex-1 truncate">{c.title}</span>
                    <SkillTag skill={c.skill} />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="px-4 py-4">
        <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-2">
          Knowledge base
        </div>
        {files.length === 0 ? (
          <span className="text-xs text-muted-foreground">No files indexed.</span>
        ) : (
          <ul className="space-y-1">
            {files.map((f) => (
              <li
                key={f}
                className="text-[11px] leading-snug text-muted-foreground"
                title={f}
              >
                {KB_LABELS[f] ?? f.replace(/^\d+-/, "").replace(/\.md$/, "")}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 text-[10px] text-muted-foreground/70">
          embedded agents · sqlite · ts
        </p>
      </div>
    </div>
  );
}
