"use client";

import type { Skill } from "@/lib/db";

export type PhaseId = "plan" | "find" | "scrape" | "kb" | "map" | "render" | "done";
export type PhaseStatus = "pending" | "running" | "done";

interface Phase {
  id: PhaseId;
  label: string;
}

const PHASES_BY_SKILL: Record<Skill, Phase[]> = {
  knowledge: [
    { id: "plan", label: "Plan" },
    { id: "kb", label: "Read KB" },
    { id: "render", label: "Answer" },
  ],
  analyze: [
    { id: "plan", label: "Plan" },
    { id: "scrape", label: "Scrape" },
    { id: "kb", label: "Read KB" },
    { id: "map", label: "Map frameworks" },
    { id: "render", label: "Render" },
  ],
  analyze_competitor: [
    { id: "plan", label: "Plan" },
    { id: "find", label: "Find competitor" },
    { id: "scrape", label: "Scrape" },
    { id: "kb", label: "Read KB" },
    { id: "map", label: "Map frameworks" },
    { id: "render", label: "Render" },
  ],
  unknown: [{ id: "plan", label: "Plan" }, { id: "render", label: "Answer" }],
};

export function getPhasesForSkill(skill: Skill): Phase[] {
  return PHASES_BY_SKILL[skill] ?? PHASES_BY_SKILL.unknown;
}

export function computePhaseStatuses(
  phases: Phase[],
  entered: Set<PhaseId>,
  isFinished: boolean
): { phase: Phase; status: PhaseStatus }[] {
  const enteredIdx = phases
    .map((p, i) => (entered.has(p.id) ? i : -1))
    .filter((i) => i >= 0);
  const maxEntered = enteredIdx.length > 0 ? Math.max(...enteredIdx) : -1;

  return phases.map((phase, i) => {
    if (isFinished) return { phase, status: "done" as const };
    if (i < maxEntered) return { phase, status: "done" as const };
    if (i === maxEntered) return { phase, status: "running" as const };
    return { phase, status: "pending" as const };
  });
}

export function AgentPipeline({
  skill,
  entered,
  isFinished,
}: {
  skill: Skill;
  entered: Set<PhaseId>;
  isFinished: boolean;
}) {
  const phases = getPhasesForSkill(skill);
  const items = computePhaseStatuses(phases, entered, isFinished);
  const isAnalyzeMode = skill === "analyze" || skill === "analyze_competitor";
  const showSlowHint = isAnalyzeMode && !isFinished;

  return (
    <div className="w-full">
      <p className="mb-2 px-1 text-[10px] uppercase tracking-wide text-muted-foreground">
        BrandLens Agent
      </p>
      <ol className="flex flex-wrap gap-2">
        {items.map(({ phase, status }, i) => (
          <li key={phase.id} className="flex items-center gap-2">
            <PhaseCard label={phase.label} status={status} index={i + 1} />
            {i < items.length - 1 && (
              <span className="select-none text-muted-foreground/40">›</span>
            )}
          </li>
        ))}
      </ol>
      {showSlowHint && (
        <p className="mt-2 px-1 text-[11px] text-muted-foreground">
          Brand analyses usually take 60-120s while the agent reads the KB frameworks it needs and drafts the 13-section report.
        </p>
      )}
    </div>
  );
}

function PhaseCard({ label, status, index }: { label: string; status: PhaseStatus; index: number }) {
  const styles = STATUS_STYLES[status];
  return (
    <div
      className={`flex min-w-[110px] flex-col rounded-md border px-3 py-2 transition-colors ${styles.border} ${styles.bg}`}
    >
      <span className={`text-[9px] font-medium uppercase tracking-wide ${styles.label}`}>
        {status === "running" ? (
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-current" />
            running
          </span>
        ) : status === "done" ? (
          "done"
        ) : (
          "pending"
        )}
      </span>
      <span className={`text-[11px] font-medium ${styles.text}`}>
        {index}. {label}
      </span>
    </div>
  );
}

const STATUS_STYLES: Record<PhaseStatus, { border: string; bg: string; label: string; text: string }> = {
  done: {
    border: "border-[var(--bl-skill-analyze)]/40",
    bg: "bg-[var(--bl-skill-analyze-bg)]/60",
    label: "text-[var(--bl-skill-analyze)]",
    text: "text-foreground",
  },
  running: {
    border: "border-[#f59e0b]/50",
    bg: "bg-[#fff5e0]",
    label: "text-[#b45309]",
    text: "text-foreground",
  },
  pending: {
    border: "border-border",
    bg: "bg-muted/40",
    label: "text-muted-foreground",
    text: "text-muted-foreground",
  },
};

export function phaseFromToolName(name: string): PhaseId | null {
  if (name.includes("scrape_url")) return "scrape";
  if (name.includes("search_web")) return "find";
  if (name === "Read" || name === "Glob" || name === "Grep") return "kb";
  return null;
}
