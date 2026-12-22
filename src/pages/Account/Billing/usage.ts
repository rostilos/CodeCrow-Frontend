import type { MonthlyUsage, ProjectBilling, UsageTotals } from '@/api_service/billing';

export const views = ['Projects', 'Members', 'Operations', 'AI keys'] as const;
export type View = typeof views[number];

const zero: UsageTotals = {
  prs: 0, reviews: 0, calls: 0, failed: 0, pending: 0, credits: 0, reserved: 0,
  inputTokens: 0, outputTokens: 0, cachedTokens: 0, inputReports: 0, outputReports: 0, cacheReports: 0,
};
const fields = Object.keys(zero) as (keyof UsageTotals)[];
const operations: Record<string, string> = { review: 'Reviews', command: 'Commands', qa_documentation: 'QA documentation' };
export type Group = UsageTotals & { key: string; name: string; source: string; eligible: number };

export function qualifyingProjects({ projects, threshold }: ProjectBilling) {
  return projects.filter(project => project.prs >= threshold).length;
}

// The breakdown is already ranked by reported tokens. Cached input is included in inputTokens.
export function tokenLeaders(rows: Group[]) {
  return rows.filter(row => row.inputTokens + row.outputTokens > 0).slice(0, 5);
}

export function breakdown(data: MonthlyUsage, view: View, project: string) {
  const groups = new Map<string, Group>();
  const total = { ...zero };
  function group(key: string, name: string, source = '') {
    if (!groups.has(key)) groups.set(key, { key, name, source, eligible: 0, ...zero });
    return groups.get(key)!;
  }
  for (const row of data.rows) {
    if (project && String(row.projectId) !== project) continue;
    if (view === 'AI keys' && row.managed === null) continue;
    const item = view === 'Projects' ? group(String(row.projectId), row.projectName)
      : view === 'Members' ? group(String(row.actorId), row.actor, row.source)
      : view === 'Operations' ? group(row.operation, operations[row.operation] ?? 'Other')
      : group(String(row.managed), row.managed ? 'Managed AI' : 'Own key');
    for (const field of fields) {
      total[field] += row[field];
      item[field] += row[field];
    }
  }
  // The fee ledger can outlive deleted projects and reviews.
  if (view === 'Projects') for (const p of data.projects) {
    if (!project || project === String(p.id)) group(String(p.id), p.name).eligible = p.prs;
  }
  const rows = [...groups.values()].sort((a, b) =>
    (b.inputTokens + b.outputTokens) - (a.inputTokens + a.outputTokens) || b.prs - a.prs || a.name.localeCompare(b.name));
  return { rows, total };
}
