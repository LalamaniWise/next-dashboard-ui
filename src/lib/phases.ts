import type { SchoolPhase } from "@prisma/client";

// Kept free of server-only imports so the registration forms can use it too

export const PHASES: SchoolPhase[] = ["PRIMARY", "SECONDARY"];

export const phaseLabels: Record<SchoolPhase, string> = {
  PRIMARY: "Primary school (Grade R to 7)",
  SECONDARY: "Secondary school (Grade 8 to 12)",
};

// Grade R is level 0
export const phaseOf = (level: number): SchoolPhase => (level <= 7 ? "PRIMARY" : "SECONDARY");

export const gradeLabel = (level: number) => (level === 0 ? "Grade R" : `Grade ${level}`);

// "Grades 8–12", "Grade R–3, 5": runs of levels joined with a dash. No
// levels means the subject isn't limited to any grade.
export const gradesSummary = (levels: number[]) => {
  if (levels.length === 0) return "All grades";
  const sorted = [...new Set(levels)].sort((a, b) => a - b);
  const runs: [number, number][] = [];
  for (const l of sorted) {
    const last = runs[runs.length - 1];
    if (last && l === last[1] + 1) last[1] = l;
    else runs.push([l, l]);
  }
  const name = (l: number) => (l === 0 ? "R" : String(l));
  const text = runs
    .map(([a, b]) => (a === b ? name(a) : `${name(a)}–${name(b)}`))
    .join(", ");
  return `${sorted.length === 1 ? "Grade" : "Grades"} ${text}`;
};
