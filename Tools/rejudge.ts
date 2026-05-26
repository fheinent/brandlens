/**
 * Re-judge existing eval reports with the new audience-neutral judge persona.
 *
 * Builds the hybrid set: v2 (2026-05-26 full) for brands not in the partial,
 * v3 (2026-05-26 partial) for the brands that were re-run. Re-runs ONLY the
 * judge on the existing analyze report text (no re-generation of reports).
 *
 * Output: Tools/eval-results/eval-2026-05-26-rejudge.md + .json
 *
 * Run: npx tsx Tools/rejudge.ts
 */

import { readFileSync, writeFileSync, existsSync } from "fs";
import { query } from "@anthropic-ai/claude-agent-sdk";

const V2_PATH = "Tools/eval-results/eval-2026-05-26.json";
const V3_PARTIAL_PATH = "Tools/eval-results/eval-2026-05-26-partial-vercel-mercadona-pepephone.json";
// v4 single-brand overrides take priority over v3-partial for the brand they contain.
const V4_OVERRIDES: Array<{ path: string; brands: string[] }> = [
  { path: "Tools/eval-results/eval-2026-05-26-partial-mercadona.json", brands: ["Mercadona"] },
];
const PARTIAL_BRANDS = new Set(["Vercel", "Mercadona", "Pepephone"]);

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

interface JudgeResult {
  raw: string;
  scores: Record<string, number>;
  overall: string;
  average: number;
}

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

interface OldResult {
  brand: { name: string; region: string; language: string };
  analyze: { text: string };
  judge: { scores: Record<string, number>; average: number; overall: string };
}

async function main() {
  const v2: OldResult[] = JSON.parse(readFileSync(V2_PATH, "utf-8"));
  const v3p: OldResult[] = JSON.parse(readFileSync(V3_PARTIAL_PATH, "utf-8"));
  const v3Map = new Map(v3p.map((r) => [r.brand.name, r]));

  // v4 single-brand overrides (most recent re-run takes priority).
  const v4Map = new Map<string, OldResult>();
  for (const ov of V4_OVERRIDES) {
    if (existsSync(ov.path)) {
      const data: OldResult[] = JSON.parse(readFileSync(ov.path, "utf-8"));
      for (const r of data) {
        if (ov.brands.includes(r.brand.name)) {
          v4Map.set(r.brand.name, r);
        }
      }
    }
  }

  // Hybrid set: v4 override > v3 partial > v2 full.
  const hybrid: OldResult[] = v2.map((r) => {
    if (v4Map.has(r.brand.name)) return v4Map.get(r.brand.name)!;
    if (PARTIAL_BRANDS.has(r.brand.name) && v3Map.has(r.brand.name)) return v3Map.get(r.brand.name)!;
    return r;
  });

  console.log(`\n=== Re-judging hybrid set (${hybrid.length} brands) with audience-neutral judge ===\n`);

  const rejudged: Array<OldResult & { judge_neutral: JudgeResult }> = [];
  let totalCost = 0;
  const start = Date.now();

  for (const r of hybrid) {
    const source = PARTIAL_BRANDS.has(r.brand.name) ? "v3-partial" : "v2-full";
    console.log(`[${r.brand.name}] source=${source} report=${r.analyze.text.length} chars`);
    const t = Date.now();
    const judge = await callJudge(r.analyze.text);
    const dur = ((Date.now() - t) / 1000).toFixed(0);
    const oldAvg = r.judge.average;
    const newAvg = judge.average;
    const delta = newAvg - oldAvg;
    const sign = delta > 0 ? "+" : "";
    console.log(`  ${Object.entries(judge.scores).map(([k, v]) => `${k.slice(0, 3)}=${v}`).join(" ")} avg=${newAvg.toFixed(2)} (was ${oldAvg.toFixed(2)}, ${sign}${delta.toFixed(2)}) ${dur}s`);
    rejudged.push({ ...r, judge_neutral: judge });
  }

  const newAvg = rejudged.reduce((a, r) => a + r.judge_neutral.average, 0) / rejudged.length;
  const oldAvg = rejudged.reduce((a, r) => a + r.judge.average, 0) / rejudged.length;
  const totalDuration = (Date.now() - start) / 1000;

  // Render comparison markdown
  const lines: string[] = [];
  lines.push(`# BrandLens Re-Judge — neutral persona\n`);
  lines.push(`Re-evaluated the hybrid set (v2-full for Stripe/Notion/Glovo, v3-partial for Vercel/Mercadona/Pepephone) with a senior-consultant audience-neutral judge persona. Same analyze reports, different evaluator framing.\n`);
  lines.push(`**Old avg (competitor-brief judge):** ${oldAvg.toFixed(2)}`);
  lines.push(`**New avg (neutral judge):** ${newAvg.toFixed(2)}`);
  lines.push(`**Delta:** ${(newAvg - oldAvg >= 0 ? "+" : "")}${(newAvg - oldAvg).toFixed(2)}\n`);
  lines.push(`Wall-clock: ${totalDuration.toFixed(0)}s\n`);

  lines.push(`## Per-brand comparison\n`);
  lines.push(`| Brand | Source | Old avg | New avg | Δ | Old dims | New dims |`);
  lines.push(`|---|---|---|---|---|---|---|`);
  for (const r of rejudged) {
    const source = PARTIAL_BRANDS.has(r.brand.name) ? "v3-partial" : "v2-full";
    const oldD = Object.entries(r.judge.scores).map(([k, v]) => `${k.slice(0, 3)}=${v}`).join(" ");
    const newD = Object.entries(r.judge_neutral.scores).map(([k, v]) => `${k.slice(0, 3)}=${v}`).join(" ");
    const d = r.judge_neutral.average - r.judge.average;
    const sign = d >= 0 ? "+" : "";
    lines.push(`| ${r.brand.name} | ${source} | ${r.judge.average.toFixed(2)} | ${r.judge_neutral.average.toFixed(2)} | ${sign}${d.toFixed(2)} | ${oldD} | ${newD} |`);
  }

  lines.push(`\n## Per-dimension averages\n`);
  lines.push(`| Dimension (new) | New avg |`);
  lines.push(`|---|---|`);
  for (const dim of JUDGE_DIMENSIONS) {
    const vals = rejudged.map((r) => r.judge_neutral.scores[dim]).filter((v) => typeof v === "number");
    const avg = vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
    lines.push(`| ${dim} | ${avg.toFixed(2)} |`);
  }

  lines.push(`\n## New judge OVERALLs\n`);
  for (const r of rejudged) {
    lines.push(`### ${r.brand.name}\n`);
    lines.push(`${r.judge_neutral.overall}\n`);
  }

  writeFileSync("Tools/eval-results/eval-2026-05-26-rejudge.md", lines.join("\n"));
  writeFileSync("Tools/eval-results/eval-2026-05-26-rejudge.json", JSON.stringify(rejudged, null, 2));

  console.log(`\n✓ Old avg ${oldAvg.toFixed(2)} → New avg ${newAvg.toFixed(2)} (${newAvg - oldAvg >= 0 ? "+" : ""}${(newAvg - oldAvg).toFixed(2)})`);
  console.log(`✓ Wrote Tools/eval-results/eval-2026-05-26-rejudge.md`);
  console.log(`✓ Wrote Tools/eval-results/eval-2026-05-26-rejudge.json`);
}

main().catch((e) => {
  console.error("FATAL", e);
  process.exit(1);
});
