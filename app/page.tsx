import { redirect } from "next/navigation";
import { listConversations } from "@/lib/db";
import { StartConversationButton } from "@/components/start-conversation-button";

export const dynamic = "force-dynamic";

export default function Home() {
  const conversations = listConversations();

  if (conversations.length > 0) {
    redirect(`/chat/${conversations[0].id}`);
  }

  return (
    <div className="flex h-full items-center justify-center px-6">
      <div className="max-w-xl text-center">
        <h1
          className="text-5xl tracking-tight"
          style={{ fontFamily: "var(--font-serif)" }}
        >
          BrandLens
        </h1>
        <p className="mt-4 text-base text-muted-foreground">
          An embedded agent that analyzes brand positioning. Ask a question about positioning theory,
          or paste a URL and get a 13-section report.
        </p>
        <div className="mt-8">
          <StartConversationButton>Start a conversation →</StartConversationButton>
        </div>
        <p className="mt-12 text-xs text-muted-foreground/70">
          Try: <span className="italic">&ldquo;What is jobs to be done?&rdquo;</span> · <span className="italic">&ldquo;Analyze stripe.com&rdquo;</span>
        </p>
      </div>
    </div>
  );
}
