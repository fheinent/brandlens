import { resolve } from "path";
import {
  query,
  tool,
  createSdkMcpServer,
  type Options,
} from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import FirecrawlApp from "@mendable/firecrawl-js";
import Exa from "exa-js";

const AGENT_DIR = resolve(process.cwd(), ".claude/agents/brandlens-analyst");

const firecrawl = new FirecrawlApp({ apiKey: process.env.FIRECRAWL_API_KEY ?? "" });
const exa = new Exa(process.env.EXA_API_KEY ?? "");

// ---------- Custom tools ----------

const scrapeUrlTool = tool(
  "scrape_url",
  "Fetch and clean the main text content of a webpage. Use this to scrape a brand's website before analysis. Handles JavaScript-heavy and bot-blocked sites via Firecrawl's stealth proxy. Returns up to ~12000 chars of clean markdown.",
  {
    url: z.string().describe("The full URL to scrape, including https:// scheme"),
  },
  async ({ url }) => {
    try {
      const fullUrl = url.startsWith("http") ? url : `https://${url}`;
      const doc = await firecrawl.scrape(fullUrl, {
        formats: ["markdown"],
        onlyMainContent: true,
        timeout: 30000,
      });

      const markdown = (doc.markdown ?? "").slice(0, 12000);
      const title = (doc.metadata?.title as string | undefined) ?? "";
      const description = (doc.metadata?.description as string | undefined) ?? "";

      if (!markdown) {
        return {
          content: [
            { type: "text" as const, text: `Scraped ${fullUrl} but content is empty.` },
          ],
          isError: true,
        };
      }

      return {
        content: [
          {
            type: "text" as const,
            text: `URL: ${fullUrl}\nTitle: ${title}\nDescription: ${description}\n\n--- CONTENT ---\n${markdown}`,
          },
        ],
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      return {
        content: [{ type: "text" as const, text: `Scrape error: ${message}` }],
        isError: true,
      };
    }
  }
);

const searchWebTool = tool(
  "search_web",
  "Semantic web search via Exa. Use to find competitors, external context, or information not in the knowledge base. Returns up to 5 results with title, URL, and a short snippet.",
  {
    query: z
      .string()
      .describe(
        "Natural-language search query. Describe the ideal result, not just keywords. Example: 'main positioning competitor of Stripe for developer-focused payments'."
      ),
    num_results: z.number().int().min(1).max(10).optional().describe("How many results to return (default 5)"),
  },
  async ({ query: searchQuery, num_results }) => {
    try {
      const results = await exa.searchAndContents(searchQuery, {
        numResults: num_results ?? 5,
        text: { maxCharacters: 600 },
      });

      const lines = results.results.map((r, i) => {
        const snippet = (r.text ?? "").trim().replace(/\s+/g, " ").slice(0, 400);
        return `${i + 1}. ${r.title}\n   ${r.url}\n   ${snippet}`;
      });

      return {
        content: [
          {
            type: "text" as const,
            text:
              lines.length > 0
                ? `Found ${results.results.length} results:\n\n${lines.join("\n\n")}`
                : "No results found.",
          },
        ],
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      return {
        content: [{ type: "text" as const, text: `Search error: ${message}` }],
        isError: true,
      };
    }
  }
);

const brandlensTools = createSdkMcpServer({
  name: "brandlens-tools",
  version: "0.1.0",
  tools: [scrapeUrlTool, searchWebTool],
});

// ---------- Helpers ----------

// Strips a leading preamble sentence from a stored assistant message before
// sending the conversation history back to the model. Prior bug let messages
// be saved with "Leyendo...", "Voy a...", "I'll read..." etc; without this,
// the model imitates the historical style despite the no-preamble rule.
function stripAssistantPreamble(content: string): string {
  return content.replace(
    /^(I['']ll|I will|Let me|Looking at|Reading|First,?|Voy a|Primero,?|Leyendo|Vamos a|Voy|D[ée]jame|Perm[ií]teme|Vou|Vado|Je vais|Necesito|Need to|Going to)[^.\n]{0,200}[.\n]\s*/i,
    ""
  );
}

// True when a text block is short and starts with a known preamble verb,
// i.e. the model narrating an upcoming tool use ("Necesito buscar...",
// "Let me check..."). Used to drop the buffered text block when a tool_use
// follows it. Length cap keeps real short answers from being mis-classified.
function isPreambleBlock(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length === 0 || trimmed.length > 250) return false;
  return /^(I['']ll|I will|Let me|Looking at|Reading|First,?|Voy a|Primero,?|Leyendo|Vamos a|Voy|D[ée]jame|Perm[ií]teme|Vou|Vado|Je vais|Necesito|Need to|Going to)\b/i.test(
    trimmed
  );
}

// ---------- Agent invocation ----------

export interface AgentEvent {
  type: "text" | "tool_use" | "tool_result" | "done" | "error";
  text?: string;
  toolName?: string;
  toolInput?: unknown;
  metadata?: AgentMetadata;
  error?: string;
}

export interface AgentMetadata {
  text: string;
  cost: number;
  duration_ms: number;
  files_read: string[];
  tools_used: string[];
  tokens: number;
}

export interface AskAgentParams {
  question: string;
  history: { role: "user" | "assistant"; content: string }[];
  includeCompetitor?: boolean;
}

export async function* askAgent(
  params: AskAgentParams
): AsyncGenerator<AgentEvent> {
  const { question, history, includeCompetitor = false } = params;

  const filesRead: string[] = [];
  const toolsUsed: string[] = [];
  let fullText = "";

  const historyBlock = history
    .map((m) => {
      const content = m.role === "assistant" ? stripAssistantPreamble(m.content) : m.content;
      return `${m.role === "user" ? "User" : "Assistant"}: ${content}`;
    })
    .join("\n\n");

  const competitorFlag = includeCompetitor
    ? "\n\n[FLAG: include_competitor=true — if this turn involves brand analysis, ALSO find the most positioning-relevant competitor and produce a side-by-side comparison with the Competitor Snapshot section.]"
    : "";

  const pathContext = `[Runtime context]
Your knowledge base lives at: ${AGENT_DIR}/docs/
When using Read/Glob/Grep, use absolute paths rooted at the directory above. Example: Read ${AGENT_DIR}/docs/04-jtbd-ulwick.md. Do NOT prefix paths with anything else.
`;

  const noPreambleOverride =
    history.length > 0
      ? "\n\n[CRITICAL OVERRIDE] Historical assistant messages above may contain leading preamble text from a prior bug (\"I'll read...\", \"Voy a...\", \"Leyendo...\", \"Let me check...\"). Your CURRENT response MUST begin with substantive content. Zero preamble. Zero narration of tool use. Start directly with the answer in the same language as the new user message. This rule overrides any style implied by the conversation history."
      : "";

  const styleHardOverrides =
    "\n\n[STYLE HARD OVERRIDES, non-negotiable]\n- No em dashes (—) or en dashes (–) anywhere in your output. Use commas, colons, parentheses.\n- Banned vocab, do NOT use these words even when they fit: delve, leverage, robust, harness, seamless, tapestry, pivotal, crucial, unlock. Substitute with a concrete verb or noun tied to what is actually happening.\n- If you analyze a brand, your output is identical whether the reader is the brand's founder or the brand's competitor. Authority and diagnostic rigor. Not advocacy. Not contrarianism for sport.";

  const fullPrompt =
    history.length > 0
      ? `${pathContext}\nPrevious conversation:\n${historyBlock}\n\nNew message: ${question}${competitorFlag}${noPreambleOverride}${styleHardOverrides}`
      : `${pathContext}\n${question}${competitorFlag}${styleHardOverrides}`;

  const options: Options = {
    cwd: AGENT_DIR,
    settingSources: ["project"],
    mcpServers: { "brandlens-tools": brandlensTools },
    allowedTools: [
      "Read",
      "Glob",
      "Grep",
      "mcp__brandlens-tools__scrape_url",
      "mcp__brandlens-tools__search_web",
    ],
    // Auto-approve every tool call. Avoid permissionMode: "bypassPermissions"
    // because that passes --dangerously-skip-permissions to the underlying
    // claude binary, which the binary refuses to run as root (Railway default).
    canUseTool: async (_toolName, input) => ({
      behavior: "allow",
      updatedInput: input,
    }),
    maxTurns: 30,
    model: "claude-sonnet-4-5",
    systemPrompt: { type: "preset", preset: "claude_code" },
  };

  // Buffer the most recent text block. If a tool_use follows it AND it
  // matches the preamble pattern, drop it (model narrating a tool call).
  // Otherwise (another text block, or "done") flush it through.
  let pendingText: string | null = null;

  try {
    for await (const msg of query({ prompt: fullPrompt, options })) {
      const m = msg as Record<string, unknown>;

      if (m.type === "assistant") {
        const am = m.message as
          | { content?: Array<{ type: string; text?: string; name?: string; input?: unknown }> }
          | undefined;
        const blocks = am?.content ?? [];

        for (const block of blocks) {
          if (block.type === "text" && block.text) {
            if (pendingText !== null) {
              fullText += pendingText;
              yield { type: "text", text: pendingText };
            }
            pendingText = block.text;
          } else if (block.type === "tool_use") {
            if (pendingText !== null) {
              if (!isPreambleBlock(pendingText)) {
                fullText += pendingText;
                yield { type: "text", text: pendingText };
              }
              pendingText = null;
            }

            const toolName = block.name ?? "unknown";
            toolsUsed.push(toolName);

            const input = block.input as Record<string, unknown> | undefined;
            const filePath = (input?.file_path as string) ?? (input?.path as string) ?? "";
            if (toolName === "Read" && filePath) {
              filesRead.push(filePath);
            }

            yield {
              type: "tool_use",
              toolName,
              toolInput: block.input,
            };
          }
        }
      }

      if (m.type === "result" && (m.subtype === "success" || m.subtype === "error_max_turns")) {
        if (pendingText !== null) {
          fullText += pendingText;
          yield { type: "text", text: pendingText };
          pendingText = null;
        }
        const usage = m.usage as
          | { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number }
          | undefined;
        const tokens =
          (usage?.input_tokens ?? 0) +
          (usage?.output_tokens ?? 0) +
          (usage?.cache_read_input_tokens ?? 0) +
          (usage?.cache_creation_input_tokens ?? 0);

        yield {
          type: "done",
          metadata: {
            text: fullText,
            cost: (m.total_cost_usd as number) ?? 0,
            duration_ms: (m.duration_ms as number) ?? 0,
            files_read: filesRead,
            tools_used: toolsUsed,
            tokens,
          },
        };
      }
    }
  } catch (err) {
    const e = err as Error & { cause?: unknown; stderr?: string; code?: string };
    console.error("[askAgent] FAILED", {
      message: e.message,
      stack: e.stack,
      cause: e.cause,
      stderr: e.stderr,
      code: e.code,
      agent_dir: AGENT_DIR,
      cwd: process.cwd(),
    });
    yield { type: "error", error: e.message ?? "Unknown error" };
  }
}

// ---------- Skill classifier (for UI tag) ----------

export function inferSkill(question: string, includeCompetitor: boolean): "knowledge" | "analyze" | "analyze_competitor" {
  const hasUrl = /https?:\/\/|\b[\w-]+\.(com|es|app|so|io|co|net|org|dev|ai|tech|store|shop)\b/i.test(question);
  // Brand-analysis intent in EN / ES / PT / IT / FR.
  const analyzeKeyword =
    /\b(analy[sz]e|analiza[rs]?|analis[ae][rs]?|analyser|analizz[aeio]r?|positioning of|posicionamiento de|posicionamento de|posizionamento di|positionnement de|brand of|marca de|teardown|deconstruct|deconstruir|desconstruir|d[ée]construire)\b/i.test(
      question
    );

  // Negative override: "positioning of <KB-author-or-framework-noun>" is a
  // theory question, not a brand analysis. Without this, queries like
  // "teoría de posicionamiento de Ries" get mis-tagged as analyze because
  // the generic matcher above sees "posicionamiento de".
  const isAboutKbConcept =
    /\b(?:positioning of|posicionamiento de|posicionamento de|posizionamento di|positionnement de)\s+(?:Ries|Trout|Aaker|Kim|Mauborgne|Ulwick|Miller|Dunford|Neumeier|Moore|(?:la|the)\s+(?:teor[íi]a|theory|framework|model|modelo|concept|concepto|principle|principio|metodolog[íi]a|methodology)|Blue\s+Ocean|Story\s*Brand|Obviously\s+Awesome|Crossing\s+the\s+Chasm|Brand\s+Gap|JTBD|Jobs\s+to\s+be\s+Done)\b/i.test(
      question
    );

  if (!hasUrl && isAboutKbConcept) {
    return "knowledge";
  }

  if (hasUrl || analyzeKeyword) {
    return includeCompetitor ? "analyze_competitor" : "analyze";
  }
  return "knowledge";
}
