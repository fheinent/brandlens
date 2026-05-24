"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Conversation, Message, Skill } from "@/lib/db";
import { SkillTag } from "./skill-tag";
import { ChatMessages } from "./chat-messages";
import { ChatInput } from "./chat-input";
import { AgentPipeline, phaseFromToolName, type PhaseId } from "./agent-pipeline";

interface ChatViewProps {
  conversation: Conversation;
  initialMessages: Message[];
}

const FOLLOWUP_HARD_LIMIT = 8;
const FOLLOWUP_SOFT_THRESHOLD = 5;

let tmpIdCounter = -1;
const nextTmpId = () => tmpIdCounter--;

export function ChatView({ conversation, initialMessages }: ChatViewProps) {
  const router = useRouter();
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [skill, setSkill] = useState<Skill>(conversation.skill);
  const [streamingText, setStreamingText] = useState("");
  const [phasesEntered, setPhasesEntered] = useState<Set<PhaseId>>(new Set());
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const userMessageCount = useMemo(
    () => messages.filter((m) => m.role === "user").length,
    [messages]
  );
  const atHardLimit = userMessageCount >= FOLLOWUP_HARD_LIMIT;

  const scrollToBottom = useCallback(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages.length, streamingText, scrollToBottom]);

  const submit = useCallback(
    async (question: string, includeCompetitor: boolean) => {
      if (isStreaming || atHardLimit) return;

      const userMsg: Message = {
        id: nextTmpId(),
        conversation_id: conversation.id,
        role: "user",
        content: question,
        cost: null,
        duration_ms: null,
        files_read: null,
        tools_used: null,
        tokens: null,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setStreamingText("");
      setPhasesEntered(new Set<PhaseId>(["plan"]));
      setStreamError(null);
      setIsStreaming(true);

      try {
        const res = await fetch(`/api/conversations/${conversation.id}/ask`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question, include_competitor: includeCompetitor }),
        });
        if (!res.ok || !res.body) {
          setStreamError(`Request failed: ${res.status}`);
          setIsStreaming(false);
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let collectedText = "";
        let metadata: Message | null = null;

        const enterPhase = (id: PhaseId) => {
          setPhasesEntered((prev) => {
            if (prev.has(id)) return prev;
            const next = new Set(prev);
            next.add(id);
            return next;
          });
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          let nlIdx = buffer.indexOf("\n\n");
          while (nlIdx !== -1) {
            const rawEvent = buffer.slice(0, nlIdx);
            buffer = buffer.slice(nlIdx + 2);
            nlIdx = buffer.indexOf("\n\n");

            const dataLine = rawEvent.split("\n").find((l) => l.startsWith("data:"));
            if (!dataLine) continue;
            const payloadStr = dataLine.slice(5).trim();
            if (!payloadStr) continue;

            let payload: Record<string, unknown>;
            try {
              payload = JSON.parse(payloadStr);
            } catch {
              continue;
            }

            switch (payload.type) {
              case "skill":
                if (typeof payload.skill === "string") {
                  setSkill(payload.skill as Skill);
                }
                break;
              case "text":
                if (typeof payload.text === "string") {
                  if (!collectedText) {
                    // First text chunk: implicitly Map frameworks phase is done, Render starts
                    enterPhase("map");
                    enterPhase("render");
                  }
                  collectedText += payload.text;
                  setStreamingText(collectedText);
                }
                break;
              case "tool_use": {
                const toolName = String(payload.toolName ?? "unknown");
                const phase = phaseFromToolName(toolName);
                if (phase) enterPhase(phase);
                break;
              }
              case "done": {
                const m = payload.metadata as
                  | {
                      text: string;
                      cost: number;
                      duration_ms: number;
                      files_read: string[];
                      tools_used: string[];
                      tokens: number;
                    }
                  | undefined;
                if (m) {
                  metadata = {
                    id: nextTmpId(),
                    conversation_id: conversation.id,
                    role: "assistant",
                    content: m.text,
                    cost: m.cost,
                    duration_ms: m.duration_ms,
                    files_read: JSON.stringify(m.files_read ?? []),
                    tools_used: JSON.stringify(m.tools_used ?? []),
                    tokens: m.tokens,
                    created_at: new Date().toISOString(),
                  };
                }
                enterPhase("done");
                break;
              }
              case "error":
                setStreamError(String(payload.error ?? "Unknown error"));
                break;
              case "stream_end":
                break;
            }
          }
        }

        if (metadata) {
          setMessages((prev) => [...prev, metadata!]);
        }
        setStreamingText("");
        setPhasesEntered(new Set());
        window.dispatchEvent(new CustomEvent("brandlens:conv-updated"));
        router.refresh();
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unknown error";
        setStreamError(message);
      } finally {
        setIsStreaming(false);
      }
    },
    [conversation.id, isStreaming, atHardLimit, router]
  );

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b border-border bg-background/80 backdrop-blur px-6 py-4">
        <h2 className="truncate text-lg font-bold tracking-tight">{conversation.title}</h2>
        <SkillTag skill={skill} />
      </header>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-6 py-6">
        {messages.length === 0 && !isStreaming ? (
          <div className="mx-auto max-w-2xl pt-16 text-center text-sm text-muted-foreground">
            <p>Ask a positioning question, or paste a brand URL to start the analysis.</p>
          </div>
        ) : (
          <>
            <ChatMessages messages={messages} />
            {isStreaming && (
              <div className="mx-auto mt-6 max-w-3xl">
                <StreamingAssistant
                  text={streamingText}
                  skill={skill}
                  phasesEntered={phasesEntered}
                />
              </div>
            )}
            {streamError && (
              <div className="mx-auto mt-4 max-w-3xl rounded-md border border-destructive/40 bg-destructive/5 px-4 py-2 text-sm text-destructive">
                {streamError}
              </div>
            )}
          </>
        )}
      </div>

      <div className="border-t border-border bg-background px-6 py-4">
        <ChatInput
          onSubmit={submit}
          disabled={isStreaming || atHardLimit}
          followUpCount={userMessageCount}
          followUpLimit={FOLLOWUP_HARD_LIMIT}
          softThreshold={FOLLOWUP_SOFT_THRESHOLD}
          atHardLimit={atHardLimit}
        />
      </div>
    </div>
  );
}

function StreamingAssistant({
  text,
  skill,
  phasesEntered,
}: {
  text: string;
  skill: Skill;
  phasesEntered: Set<PhaseId>;
}) {
  const isFinished = phasesEntered.has("done");
  return (
    <div className="flex flex-col gap-3">
      <AgentPipeline skill={skill} entered={phasesEntered} isFinished={isFinished} />
      {(text || phasesEntered.has("render")) && (
        <article className="rounded-lg border border-border bg-card px-5 py-4 text-sm leading-relaxed text-card-foreground">
          {text || <span className="text-muted-foreground">Rendering…</span>}
          {text && !isFinished && <span className="ml-0.5 inline-block animate-pulse">▍</span>}
        </article>
      )}
    </div>
  );
}
