import type { Skill } from "@/lib/db";

const VARIANTS: Record<Skill, { label: string; fg: string; bg: string }> = {
  knowledge: {
    label: "knowledge",
    fg: "var(--bl-skill-knowledge)",
    bg: "var(--bl-skill-knowledge-bg)",
  },
  analyze: {
    label: "analyze",
    fg: "var(--bl-skill-analyze)",
    bg: "var(--bl-skill-analyze-bg)",
  },
  analyze_competitor: {
    label: "+ competitor",
    fg: "var(--bl-skill-competitor)",
    bg: "var(--bl-skill-competitor-bg)",
  },
  unknown: {
    label: "—",
    fg: "var(--muted-foreground)",
    bg: "var(--muted)",
  },
};

export function SkillTag({ skill, className = "" }: { skill: Skill; className?: string }) {
  const v = VARIANTS[skill];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide ${className}`}
      style={{ color: v.fg, backgroundColor: v.bg }}
    >
      {v.label}
    </span>
  );
}
