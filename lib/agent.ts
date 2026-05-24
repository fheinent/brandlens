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
    .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
    .join("\n\n");

  const competitorFlag = includeCompetitor
    ? "\n\n[FLAG: include_competitor=true — if this turn involves brand analysis, ALSO find the most positioning-relevant competitor and produce a side-by-side comparison with the Competitor Snapshot section.]"
    : "";

  const pathContext = `[Runtime context]
Your knowledge base lives at: ${AGENT_DIR}/docs/
When using Read/Glob/Grep, use absolute paths rooted at the directory above. Example: Read ${AGENT_DIR}/docs/04-jtbd-ulwick.md. Do NOT prefix paths with anything else.
`;

  const fullPrompt =
    history.length > 0
      ? `${pathContext}\nPrevious conversation:\n${historyBlock}\n\nNew message: ${question}${competitorFlag}`
      : `${pathContext}\n${question}${competitorFlag}`;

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
    permissionMode: "bypassPermissions",
    maxTurns: 30,
    model: "claude-sonnet-4-5",
    systemPrompt: { type: "preset", preset: "claude_code" },
  };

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
            fullText += block.text;
            yield { type: "text", text: block.text };
          } else if (block.type === "tool_use") {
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
    const message = err instanceof Error ? err.message : "Unknown error";
    yield { type: "error", error: message };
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

  if (hasUrl || analyzeKeyword) {
    return includeCompetitor ? "analyze_competitor" : "analyze";
  }
  return "knowledge";
}
