import type { CloudUsage } from '@/api_service/admin/adminSettings.interface';

const fields = [
  'invocations', 'incomplete', 'failed', 'unknown_cost_calls', 'unknown_token_calls', 'unreported_holds',
  'reported_input_tokens', 'reported_output_tokens', 'cached_input_tokens', 'cache_write_tokens',
  'settled_credits', 'provider_cost_usd', 'reconciled_cost_usd', 'estimated_cost_usd',
] as const;

type Totals = Pick<CloudUsage, typeof fields[number]>;
export type Scope = { id: number; name: string };

function totals(rows: CloudUsage[]) {
  const result = {} as Totals;
  for (const field of fields) {
    // SQL SUM returns null when the provider never supplied this counter.
    result[field] = rows.reduce<number | null>((sum, row) =>
      row[field] == null ? sum : (sum ?? 0) + row[field], null);
  }
  const { provider_cost_usd: native, reconciled_cost_usd: verified } = result;
  const confirmed = native == null && verified == null ? null : (native ?? 0) + (verified ?? 0);
  return { ...result, confirmed };
}

export function breakdown(data: CloudUsage[], provider: string, workspace?: Scope, project?: Scope) {
  const rows = data.filter(r => r.managed && (!provider || (r.provider ?? 'Unknown') === provider)
    && (!workspace || r.workspace_id === workspace.id) && (!project || r.project_id === project.id));
  const groups = new Map<string, CloudUsage[]>();
  for (const row of rows) {
    const key = !workspace ? String(row.workspace_id) : !project ? String(row.project_id)
      : JSON.stringify([row.provider, row.model_id, row.operation]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(row);
  }
  const items = Array.from(groups, ([key, group]) => {
    const row = group[0];
    const id = workspace ? row.project_id : row.workspace_id;
    const name = !workspace ? row.workspace_name ?? 'Deleted workspace'
      : !project ? row.project_name ?? 'Deleted project' : row.model_id ?? 'Unknown model';
    const detail = project ? (row.provider ?? 'Unknown') + ' · ' + row.operation.replace(/_/g, ' ') : '#' + id;
    return { key, id, name, detail, ...totals(group) };
  });
  items.sort((a, b) => (b.confirmed ?? 0) - (a.confirmed ?? 0)
    || (b.estimated_cost_usd ?? 0) - (a.estimated_cost_usd ?? 0) || a.name.localeCompare(b.name));
  return { items, total: totals(rows) };
}
