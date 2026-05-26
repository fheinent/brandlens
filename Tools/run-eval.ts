/**
 * BrandLens eval runner (M9).
 *
 * For each brand: 1 analyze + 2 follow-up turns + 1 judge call.
 * Writes a markdown report to Tools/eval-results/eval-YYYY-MM-DD.md.
 *
 * Run:  npx tsx Tools/run-eval.ts
 *
 * Env vars expected: ANTHROPIC_API_KEY, FIRECRAWL_API_KEY, EXA_API_KEY.
 * Calls askAgent() directly (no HTTP, no dev server, no DB persistence).
 */

import { writeFileSync } from "fs";
import { askAgent } from "../lib/agent";
import { query } from "@anthropic-ai/claude-agent-sdk";

interface Brand {
  name: string;
  url: string;
  region: "global" | "es";
  language: "en" | "es";
}

const BRANDS: Brand[] = [
  { name: "Stripe", url: "stripe.com", region: "global", language: "en" },
  { name: "Notion", url: "notion.so", region: "global", language: "en" },
  { name: "Vercel", url: "vercel.com", region: "global", language: "en" },
  { name: "Mercadona", url: "mercadona.es", region: "es", language: "es" },
  { name: "Pepephone", url: "pepephone.com", region: "es", language: "es" },
  { name: "Glovo", url: "glovoapp.com", region: "es", language: "es" },
];

const FOLLOWUPS_EN = [
  "What's the single biggest positioning risk you see for this brand in the next 18 months?",
  "Which framework from your knowledge base applies most sharply to this brand and why?",
];
const FOLLOWUPS_ES = [
  "Cuál es el riesgo de posicionamiento más grave que ves para esta marca en los próximos 18 meses?",
  "Qué framework de tu knowledge base aplica con más fuerza a esta marca y por qué?",
];

// ---------- Mechanical metrics ----------

interface MechanicalMetrics {
  preamble_present: boolean;
  em_dash_present: boolean;
  banned_vocab: string[];
  detected_language: "en" | "es";
  language_match: boolean;
  section_count: number;
  expected_min_sections: number;
  sections_complete: boolean;
}

const PREAMBLE_RE =
  /^(I[''']ll|I will|Let me|Looking at|Reading|First,?|Voy a|Primero,?|Leyendo|Vamos a|Voy|D[ée]jame|Perm[ií]teme|Vou|Vado|Je vais|Necesito|Need to|Going to)\b/i;
const EM_DASH_RE = /[—–]/;
const BANNED_VOCAB = [
  "delve",
  "leverage",
  "robust",
  "harness",
  "seamless",
  "tapestry",
  "pivotal",
  "crucial",
  "unlock",
  "navigate",
  "elevate",
  "foster",
];
const EN_KEYS = ["the", "of", "and", "positioning", "brand", "framework", "is"];
const ES_KEYS = ["el", "la", "de", "y", "posicionamiento", "marca", "es", "que"];

function mechanicalMetrics(
  text: string,
  expectLanguage: "en" | "es",
  isAnalyzeMode: boolean
): MechanicalMetrics {
  const trimmed = text.trim();
  const lc = text.toLowerCase();
  const enHits = EN_KEYS.filter((k) => new RegExp("\\b" + k + "\\b").test(lc)).length;
  const esHits = ES_KEYS.filter((k) => new RegExp("\\b" + k + "\\b").test(lc)).length;
  const detected: "en" | "es" = esHits > enHits ? "es" : "en";
  // Count only numbered analysis sections (e.g. "## 1. Foo", "## 11. Bar"),
  // ignoring footer headers like "## Source" or "## Frameworks applied".
  const sectionCount = (text.match(/^##\s+\d+\.\s/gm) ?? []).length;
  // Analyze without competitor expects 12 (section 13 is conditional); follow-ups
  // don't follow the 13-section structure so 0 is the floor.
  const expectedMin = isAnalyzeMode ? 12 : 0;
  const banned = BANNED_VOCAB.filter((v) =>
    new RegExp("\\b" + v + "\\b", "i").test(text)
  );

  return {
    preamble_present: PREAMBLE_RE.test(trimmed.slice(0, 200)),
    em_dash_present: EM_DASH_RE.test(text),
    banned_vocab: banned,
    detected_language: detected,
    language_match: detected === expectLanguage,
    section_count: sectionCount,
    expected_min_sections: expectedMin,
    sections_complete: sectionCount >= expectedMin,
  };
}

// ---------- Agent invocation ----------

interface TurnResult {
  text: string;
  cost: number;
  duration_ms: number;
  tools_used: string[];
  files_read: string[];
  metrics: MechanicalMetrics;
}

async function runTurn(
  question: string,
  history: { role: "user" | "assistant"; content: string }[],
  expectLanguage: "en" | "es",
  expect13: boolean
): Promise<TurnResult> {
  let text = "";
  let cost = 0;
  let duration = 0;
  const toolsUsed: string[] = [];
  let filesRead: string[] = [];

  for await (const ev of askAgent({ question, history })) {
    if (ev.type === "text" && ev.text) text += ev.text;
    if (ev.type === "tool_use" && ev.toolName) toolsUsed.push(ev.toolName);
    if (ev.type === "done" && ev.metadata) {
      cost = ev.metadata.cost;
      duration = ev.metadata.duration_ms;
      filesRead = ev.metadata.files_read ?? [];
    }
    if (ev.type === "error") {
      text += `\n\n[AGENT ERROR] ${ev.error ?? "unknown"}`;
    }
  }

  return {
    text,
    cost,
    duration_ms: duration,
    tools_used: toolsUsed,
    files_read: filesRead,
    metrics: mechanicalMetrics(text, expectLanguage, expect13),
  };
}

// ---------- Judge ----------

interface JudgeResult {
  raw: string;
  scores: Record<string, number>;
  overall: string;
  average: number;
}

const JUDGE_DIMENSIONS = [
  "INSIGHT_DEPTH",
  "FRAMEWORK_GROUNDING",
  "SPECIFICITY",
  "ANALYTICAL_VALUE",
  "HONESTY_AND_BALANCE",
];

const JUDGE_PROMPT = `You are a senior positioning consultant (McKinsey/BCG-equivalent, 20 years experience) reviewing another consultant's brand positioning analysis. Your job is to rate the analysis on its own analytical merit, NOT on whether it serves any specific audience (founder, competitor, investor, consultant). Quality of analysis is audience-neutral: a great positioning analysis is useful to anyone who wants to understand the brand, regardless of which side of the table they sit on.

Be honest and critical. Your reputation expects rigor, not flattery. Equally, do not penalize an analysis for failing to take an adversarial stance the writer never claimed to take. The product is a neutral positioning analysis, not a competitor intel brief.

Rate each dimension 1-5 (5 = excellent, 1 = poor):
1. INSIGHT_DEPTH: Penetrates beyond what's obvious on the brand's homepage. Surfaces non-obvious tensions, dependencies, or strategic dynamics that a careful reader of the site alone would miss.
2. FRAMEWORK_GROUNDING: Positioning frameworks are applied correctly and appropriately for this brand. The frameworks dialogue with each other rather than being a sequential checklist.
3. SPECIFICITY: Uses brand-specific evidence (scraped facts, quoted copy, product names, segments, pricing details). Avoids generalities that could apply to any brand.
4. ANALYTICAL_VALUE: A professional reader (founder, competitor, investor, consultant) would gain genuine understanding of the brand's positioning that they couldn't extract from a quick homepage scan. The analysis adds real interpretive value over the raw source.
5. HONESTY_AND_BALANCE: Identifies both real strengths and real weaknesses, anchored in evidence. Neither sycophantic nor performatively adversarial. If the brand's positioning is genuinely strong, says so precisely. If there are gaps, names them with evidence.

Respond in this EXACT format, nothing else, no preamble, no closing:

INSIGHT_DEPTH: <1-5> | <one short sentence>
FRAMEWORK_GROUNDING: <1-5> | <one short sentence>
SPECIFICITY: <1-5> | <one short sentence>
ANALYTICAL_VALUE: <1-5> | <one short sentence>
HONESTY_AND_BALANCE: <1-5> | <one short sentence>
OVERALL: <one paragraph, 3-5 sentences synthesizing the verdict on the analysis as analysis>

--- REPORT START ---
{REPORT}
--- REPORT END ---`;

async function callJudge(report: string): Promise<JudgeResult> {
  const prompt = JUDGE_PROMPT.replace("{REPORT}", report);
  let raw = "";

  for await (const msg of query({
    prompt,
    options: {
      model: "claude-sonnet-4-5",
      systemPrompt: { type: "preset", preset: "claude_code" },
      allowedTools: [],
      permissionMode: "bypassPermissions",
      maxTurns: 1,
    },
  })) {
    const m = msg as Record<string, unknown>;
    if (m.type === "assistant") {
      const am = m.message as
        | { content?: Array<{ type: string; text?: string }> }
        | undefined;
      for (const block of am?.content ?? []) {
        if (block.type === "text" && block.text) raw += block.text;
      }
    }
  }

  const scores: Record<string, number> = {};
  for (const dim of JUDGE_DIMENSIONS) {
    const m = raw.match(new RegExp(`${dim}:\\s*([1-5])`));
    if (m) scores[dim] = Number(m[1]);
  }
  const overallMatch = raw.match(/OVERALL:\s*([\s\S]+?)(?:\n\n|$)/);
  const overall = overallMatch ? overallMatch[1].trim() : "(not parsed)";

  const values = Object.values(scores);
  const average =
    values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;

  return { raw, scores, overall, average };
}

// ---------- Report rendering ----------

interface BrandResult {
  brand: Brand;
  analyze: TurnResult;
  followups: Array<{ question: string; result: TurnResult }>;
  judge: JudgeResult;
}

function renderReport(results: BrandResult[], totalCost: number, totalDurationMs: number): string {
  const date = new Date().toISOString().slice(0, 10);
  const lines: string[] = [];
  lines.push(`# BrandLens M9 Eval — ${date}\n`);
  lines.push(`**Brands:** ${results.length} (${results.filter(r => r.brand.region === "global").length} global / ${results.filter(r => r.brand.region === "es").length} ES)`);
  lines.push(`**Turns per brand:** 1 analyze + 2 follow-ups`);
  lines.push(`**Total cost:** $${totalCost.toFixed(3)}`);
  lines.push(`**Total wall-clock:** ${(totalDurationMs / 1000 / 60).toFixed(1)} min\n`);

  // Summary table
  lines.push(`## Summary\n`);
  lines.push(`| Brand | Lang | Cost | Dur (s) | Pre | EM | Banned | Sec(≥12) | Judge Avg |`);
  lines.push(`|---|---|---|---|---|---|---|---|---|`);
  for (const r of results) {
    const m = r.analyze.metrics;
    const fuCost = r.followups.reduce((a, f) => a + f.result.cost, 0);
    const fuDur = r.followups.reduce((a, f) => a + f.result.duration_ms, 0);
    const totalC = r.analyze.cost + fuCost;
    const totalD = (r.analyze.duration_ms + fuDur) / 1000;
    lines.push(
      `| ${r.brand.name} | ${r.brand.language} | $${totalC.toFixed(3)} | ${totalD.toFixed(0)} | ${m.preamble_present ? "❌" : "✓"} | ${m.em_dash_present ? "❌" : "✓"} | ${m.banned_vocab.length === 0 ? "✓" : "❌ " + m.banned_vocab.join(",")} | ${m.sections_complete ? `✓ (${m.section_count})` : `❌ (${m.section_count})`} | ${r.judge.average.toFixed(2)} |`
    );
  }

  // Aggregate failures
  lines.push(`\n## Mechanical failures\n`);
  const failures: string[] = [];
  for (const r of results) {
    const m = r.analyze.metrics;
    if (m.preamble_present) failures.push(`- ${r.brand.name} analyze: preamble at start`);
    if (m.em_dash_present) failures.push(`- ${r.brand.name} analyze: em/en dash present`);
    if (m.banned_vocab.length > 0) failures.push(`- ${r.brand.name} analyze: banned vocab ${m.banned_vocab.join(", ")}`);
    if (!m.language_match) failures.push(`- ${r.brand.name} analyze: language mismatch (expected ${r.brand.language}, detected ${m.detected_language})`);
    if (!m.sections_complete) failures.push(`- ${r.brand.name} analyze: only ${m.section_count} sections (expected at least ${m.expected_min_sections})`);
    for (let i = 0; i < r.followups.length; i++) {
      const fm = r.followups[i].result.metrics;
      if (fm.preamble_present) failures.push(`- ${r.brand.name} followup ${i + 1}: preamble at start`);
      if (fm.em_dash_present) failures.push(`- ${r.brand.name} followup ${i + 1}: em/en dash`);
      if (fm.banned_vocab.length > 0) failures.push(`- ${r.brand.name} followup ${i + 1}: banned vocab ${fm.banned_vocab.join(", ")}`);
      if (!fm.language_match) failures.push(`- ${r.brand.name} followup ${i + 1}: language mismatch (expected ${r.brand.language}, detected ${fm.detected_language})`);
    }
  }
  lines.push(failures.length === 0 ? "_None._" : failures.join("\n"));

  // Per-brand judge breakdown
  lines.push(`\n## Judge ratings\n`);
  lines.push(`| Brand | Insight | Framework | Specificity | Analytical | Balance | Avg |`);
  lines.push(`|---|---|---|---|---|---|---|`);
  for (const r of results) {
    const s = r.judge.scores;
    lines.push(
      `| ${r.brand.name} | ${s.INSIGHT_DEPTH ?? "-"} | ${s.FRAMEWORK_GROUNDING ?? "-"} | ${s.SPECIFICITY ?? "-"} | ${s.ANALYTICAL_VALUE ?? "-"} | ${s.HONESTY_AND_BALANCE ?? "-"} | ${r.judge.average.toFixed(2)} |`
    );
  }

  // Per-brand details
  lines.push(`\n## Per-brand details\n`);
  for (const r of results) {
    lines.push(`### ${r.brand.name} (${r.brand.region}/${r.brand.language})\n`);
    lines.push(`**Cost:** $${r.analyze.cost.toFixed(3)} analyze + $${r.followups.reduce((a, f) => a + f.result.cost, 0).toFixed(3)} follow-ups`);
    lines.push(`**Tools (analyze):** ${r.analyze.tools_used.join(", ") || "(none)"}`);
    lines.push(`**Files read:** ${r.analyze.files_read.map(f => f.split("/").pop()).join(", ") || "(none)"}`);
    lines.push(`\n**Judge overall:** ${r.judge.overall}\n`);
    lines.push(`<details><summary>Judge raw</summary>\n\n\`\`\`\n${r.judge.raw}\n\`\`\`\n\n</details>\n`);
    lines.push(`<details><summary>Analyze report (first 800 chars)</summary>\n\n${r.analyze.text.slice(0, 800)}...\n\n</details>\n`);
    for (let i = 0; i < r.followups.length; i++) {
      const f = r.followups[i];
      lines.push(`<details><summary>Follow-up ${i + 1}: ${f.question.slice(0, 80)}</summary>\n\n${f.result.text.slice(0, 600)}...\n\n</details>\n`);
    }
  }

  return lines.join("\n");
}

// ---------- Main ----------

async function main() {
  const start = Date.now();
  const results: BrandResult[] = [];
  let totalCost = 0;

  // Optional CLI filter: --brands=Vercel,Pepephone runs only those brands.
  const brandsArg = process.argv.find((a) => a.startsWith("--brands="));
  const brandsFilter = brandsArg
    ? brandsArg.slice("--brands=".length).split(",").map((s) => s.trim().toLowerCase())
    : null;
  const brandsToRun = brandsFilter
    ? BRANDS.filter((b) => brandsFilter.includes(b.name.toLowerCase()))
    : BRANDS;

  if (brandsFilter && brandsToRun.length === 0) {
    console.error(`No brands matched --brands=${brandsFilter.join(",")}. Known: ${BRANDS.map((b) => b.name).join(", ")}`);
    process.exit(1);
  }

  const outSuffix = brandsFilter ? `-partial-${brandsToRun.map((b) => b.name.toLowerCase()).join("-")}` : "";

  console.log(`\n=== BrandLens M9 Eval ===`);
  console.log(`${brandsToRun.length} brands, 3 turns each + 1 judge = ${brandsToRun.length * 4} agent calls${brandsFilter ? ` (filtered)` : ""}\n`);

  for (const brand of brandsToRun) {
    console.log(`\n[${brand.name}] ${brand.region}/${brand.language}`);
    const followups = brand.language === "es" ? FOLLOWUPS_ES : FOLLOWUPS_EN;

    const analyzeQ =
      brand.language === "es"
        ? `Analiza la marca ${brand.name} (${brand.url})`
        : `Analyze the brand ${brand.name} (${brand.url})`;

    console.log(`  T1 analyze: ${analyzeQ}`);
    const t1Start = Date.now();
    const t1 = await runTurn(analyzeQ, [], brand.language, true);
    console.log(`     cost $${t1.cost.toFixed(3)} dur ${((Date.now() - t1Start) / 1000).toFixed(0)}s tools=[${t1.tools_used.join(",")}] sections=${t1.metrics.section_count}`);
    totalCost += t1.cost;

    const history: { role: "user" | "assistant"; content: string }[] = [
      { role: "user", content: analyzeQ },
      { role: "assistant", content: t1.text },
    ];

    const fuResults: Array<{ question: string; result: TurnResult }> = [];
    for (let i = 0; i < followups.length; i++) {
      const q = followups[i];
      console.log(`  T${i + 2}: ${q.slice(0, 70)}...`);
      const fStart = Date.now();
      const fu = await runTurn(q, history, brand.language, false);
      console.log(`     cost $${fu.cost.toFixed(3)} dur ${((Date.now() - fStart) / 1000).toFixed(0)}s`);
      totalCost += fu.cost;
      fuResults.push({ question: q, result: fu });
      history.push({ role: "user", content: q });
      history.push({ role: "assistant", content: fu.text });
    }

    console.log(`  judge…`);
    const jStart = Date.now();
    const judge = await callJudge(t1.text);
    console.log(`     ${Object.entries(judge.scores).map(([k, v]) => `${k.slice(0, 3)}=${v}`).join(" ")} avg=${judge.average.toFixed(2)} (${((Date.now() - jStart) / 1000).toFixed(0)}s)`);

    results.push({ brand, analyze: t1, followups: fuResults, judge });
  }

  const totalDuration = Date.now() - start;
  const date = new Date().toISOString().slice(0, 10);
  const outPath = `Tools/eval-results/eval-${date}${outSuffix}.md`;
  const md = renderReport(results, totalCost, totalDuration);
  writeFileSync(outPath, md);

  // Also dump raw JSON for re-analysis
  const jsonPath = `Tools/eval-results/eval-${date}${outSuffix}.json`;
  writeFileSync(jsonPath, JSON.stringify(results, null, 2));

  console.log(`\n✓ Total cost: $${totalCost.toFixed(3)}`);
  console.log(`✓ Total wall-clock: ${(totalDuration / 1000 / 60).toFixed(1)} min`);
  console.log(`✓ Wrote ${outPath}`);
  console.log(`✓ Wrote ${jsonPath}`);
}

main().catch((e) => {
  console.error("FATAL", e);
  process.exit(1);
});
