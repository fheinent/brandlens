"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";

interface ChatInputProps {
  onSubmit: (question: string, includeCompetitor: boolean) => void;
  disabled?: boolean;
  followUpCount: number;
  followUpLimit: number;
  softThreshold: number;
  atHardLimit: boolean;
}

export function ChatInput({
  onSubmit,
  disabled,
  followUpCount,
  followUpLimit,
  softThreshold,
  atHardLimit,
}: ChatInputProps) {
  const [value, setValue] = useState("");
  const [includeCompetitor, setIncludeCompetitor] = useState(false);
  const taRef = useRef<HTMLTextAreaElement | null>(null);

  const send = () => {
    const trimmed = value.trim();
    if (!trimmed || disabled) return;
    onSubmit(trimmed, includeCompetitor);
    setValue("");
    requestAnimationFrame(() => taRef.current?.focus());
  };

  const placeholder = atHardLimit
    ? "Conversation limit reached. Start a new conversation to continue."
    : "Ask about positioning, or paste a URL to analyze…";

  const counterColor =
    followUpCount >= followUpLimit
      ? "text-destructive"
      : followUpCount >= softThreshold
        ? "text-[#b45309]"
        : "text-muted-foreground";

  return (
    <div className="mx-auto max-w-3xl">
      {atHardLimit && (
        <div
          role="status"
          className="mb-3 rounded-xl border border-[#fcd34d] bg-[#fef3c7] px-4 py-3 text-sm text-[#78350f] shadow-[0_1px_0_rgba(0,0,0,0.02)]"
        >
          <span className="font-semibold">Conversation limit reached.</span>{" "}
          You&apos;ve used all {followUpLimit} questions in this thread. Start a new conversation to keep asking or analyze another brand.
        </div>
      )}
      <div className="flex items-end gap-2 rounded-xl border border-border bg-card p-2 shadow-[0_1px_0_rgba(0,0,0,0.02)]">
        <textarea
          ref={taRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          rows={1}
          placeholder={placeholder}
          disabled={disabled}
          className="flex-1 resize-none bg-transparent px-2 py-1.5 text-sm outline-none placeholder:text-muted-foreground disabled:opacity-50"
          style={{ minHeight: "32px", maxHeight: "160px" }}
        />
        <Button onClick={send} disabled={disabled || !value.trim()} size="sm">
          {disabled ? "…" : "Send"}
        </Button>
      </div>
      <div className="mt-2 flex items-center justify-between gap-3 pl-1 pr-1 text-xs">
        <label className="flex cursor-pointer items-center gap-2 text-muted-foreground">
          <input
            type="checkbox"
            checked={includeCompetitor}
            onChange={(e) => setIncludeCompetitor(e.target.checked)}
            disabled={disabled}
            className="h-3.5 w-3.5 cursor-pointer accent-[var(--bl-skill-competitor)]"
          />
          Include competitor comparison
        </label>
        <span className={`tabular-nums ${counterColor}`} title="Follow-up questions in this conversation">
          {followUpCount}/{followUpLimit} {atHardLimit ? "· limit reached" : followUpCount >= softThreshold ? "· approaching limit" : ""}
        </span>
      </div>
    </div>
  );
}
