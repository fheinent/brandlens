"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Components } from "react-markdown";
import type { Message } from "@/lib/db";
import { MessageMetadata } from "./message-metadata";
import { ReportCard } from "./report-card";

export function ChatMessages({ messages }: { messages: Message[] }) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      {messages.map((m) =>
        m.role === "user" ? (
          <UserBubble key={m.id} message={m} />
        ) : (
          <AssistantTurn key={m.id} message={m} />
        )
      )}
    </div>
  );
}

function isBrandReport(content: string): boolean {
  // A report has section 1 and at least section 12 (recommendations).
  // Section 13 only appears in competitor mode.
  return /##\s*1\.\s+\S/.test(content) && /##\s*12\.\s+\S/.test(content);
}

function UserBubble({ message }: { message: Message }) {
  return (
    <div className="flex justify-end">
      <div
        className="max-w-[80%] rounded-2xl rounded-br-sm px-4 py-2.5 text-sm"
        style={{
          backgroundColor: "var(--bl-user-bubble)",
          color: "var(--bl-user-bubble-fg)",
        }}
      >
        {message.content}
      </div>
    </div>
  );
}

function AssistantTurn({ message }: { message: Message }) {
  const isReport = isBrandReport(message.content);
  return isReport ? <ReportDeliverable message={message} /> : <KnowledgeBubble message={message} />;
}

function KnowledgeBubble({ message }: { message: Message }) {
  return (
    <div className="flex flex-col items-start gap-2">
      <article className="max-w-[85%] rounded-2xl rounded-bl-sm border border-border bg-card px-4 py-3 text-sm text-card-foreground shadow-[0_1px_0_rgba(0,0,0,0.02)]">
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
          {message.content}
        </ReactMarkdown>
      </article>
      <MessageMetadata message={message} />
    </div>
  );
}

function ReportDeliverable({ message }: { message: Message }) {
  return (
    <div className="flex flex-col items-center gap-3">
      <article className="w-full max-w-[680px] rounded-xl border border-border bg-card px-8 py-7 text-card-foreground shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={reportMarkdownComponents}>
          {message.content}
        </ReactMarkdown>
      </article>
      <div className="w-full max-w-[680px]">
        <MessageMetadata message={message} />
      </div>
      <ReportCard message={message} />
    </div>
  );
}

const markdownComponents: Components = {
  h1: (props) => <h1 className="mt-0 mb-3 text-xl font-semibold" {...props} />,
  h2: (props) => <h2 className="mt-5 mb-2 text-base font-semibold" {...props} />,
  h3: (props) => <h3 className="mt-4 mb-1.5 text-sm font-semibold" {...props} />,
  p: (props) => <p className="my-2 text-sm leading-relaxed" {...props} />,
  ul: (props) => <ul className="my-2 ml-5 list-disc text-sm leading-relaxed" {...props} />,
  ol: (props) => <ol className="my-2 ml-5 list-decimal text-sm leading-relaxed" {...props} />,
  li: (props) => <li className="my-0.5" {...props} />,
  blockquote: (props) => (
    <blockquote
      className="my-2 border-l-2 border-border pl-3 text-sm italic text-muted-foreground"
      {...props}
    />
  ),
  code: (props) => (
    <code
      className="rounded bg-muted px-1 py-0.5 text-[0.85em]"
      style={{ fontFamily: "var(--font-mono)" }}
      {...props}
    />
  ),
  a: (props) => (
    <a
      className="underline decoration-muted-foreground/40 underline-offset-2 hover:decoration-foreground"
      target="_blank"
      rel="noopener noreferrer"
      {...props}
    />
  ),
};

const reportMarkdownComponents: Components = {
  ...markdownComponents,
  h1: (props) => <h1 className="mt-0 mb-4 text-2xl font-semibold tracking-tight" {...props} />,
  h2: (props) => <h2 className="mt-6 mb-2 text-base font-semibold" {...props} />,
  h3: (props) => <h3 className="mt-4 mb-1.5 text-sm font-semibold uppercase tracking-wide text-muted-foreground" {...props} />,
};
