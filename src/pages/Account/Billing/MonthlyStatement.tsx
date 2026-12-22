import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCheck, Coins, Cpu, GitPullRequest } from 'lucide-react';
import { billingApi, type MonthlyUsage, type UsageTotals } from '@/api_service/billing';
import { formatCurrency } from '@/hooks/useSubscription';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { breakdown, qualifyingProjects, tokenLeaders, views, type Group, type View } from './usage';

const count = new Intl.NumberFormat();
const credits = new Intl.NumberFormat(undefined, { maximumFractionDigits: 6 });
const tokens = (value: number, reports: number) => reports ? count.format(value) : '—';
const totalTokens = (row: UsageTotals) => tokens(row.inputTokens + row.outputTokens, row.inputReports + row.outputReports);

export function MonthlyStatement({ slug, current }: { slug: string; current: string }) {
  const [selected, setSelected] = useState('');
  const month = selected || current;
  const { data, isPending, refetch } = useQuery({
    queryKey: ['billing', slug, 'usage', month],
    queryFn: () => billingApi.getUsage(slug, month),
    refetchInterval: month === current ? 60000 : false,
  });
  return <Card>
    <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
      <CardTitle>Monthly usage</CardTitle>
      <label className="text-sm">UTC month
        <input type="month" max={current} value={month} className="ml-2 rounded-md border bg-background px-2 py-1"
          onChange={e => { if (e.target.validity.valid) setSelected(e.target.value); }} />
      </label>
    </CardHeader>
    <CardContent className="space-y-4 text-sm">
      {data && 'rows' in data ? <Report key={month} data={data} current={month === current} />
        : isPending ? <p role="status">Loading usage…</p>
        : <p role="alert">Usage unavailable. <Button variant="outline" onClick={() => refetch()}>Retry</Button></p>}
    </CardContent>
  </Card>;
}

function TokenChart({ rows }: { rows: Group[] }) {
  const leaders = tokenLeaders(rows);
  if (!leaders.length) return null;
  const max = leaders[0].inputTokens + leaders[0].outputTokens;
  return <figure className="space-y-3 rounded-lg border p-4">
    <figcaption className="flex flex-wrap items-center justify-between gap-2">
      <span className="font-semibold">Recorded tokens{rows.length > 5 && ' · Top 5'}</span>
      <span className="flex items-center gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-accent" />Input</span>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-primary" />Output</span>
      </span>
    </figcaption>
    {leaders.map(row => <div key={row.key} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 sm:grid-cols-[minmax(6rem,20%)_1fr_auto]">
      <span className="truncate" title={row.name}>{row.name}</span>
      <div aria-hidden="true" className="col-span-2 row-start-2 flex h-3 overflow-hidden rounded bg-muted sm:col-span-1 sm:row-auto">
        <span className="bg-accent" style={{ width: (100 * row.inputTokens / max) + '%' }} />
        <span className="bg-primary" style={{ width: (100 * row.outputTokens / max) + '%' }} />
      </div>
      <span className="text-right text-sm font-medium tabular-nums sm:min-w-24">
        {totalTokens(row)}
        <span className="sr-only"> tokens, input {tokens(row.inputTokens, row.inputReports)}, output {tokens(row.outputTokens, row.outputReports)}</span>
      </span>
    </div>)}
  </figure>;
}

function Report({ data, current }: { data: MonthlyUsage; current: boolean }) {
  const [view, setView] = useState<View>('Projects');
  const [project, setProject] = useState('');
  const [details, setDetails] = useState(false);
  const all = breakdown(data, 'Projects', '');
  const { rows, total } = project || view !== 'Projects' ? breakdown(data, view, project) : all;
  const order = data.orders.find(o => o.month === data.month);
  const billable = order?.units ?? qualifyingProjects(data);
  const stats = [
    ['Distinct PRs', count.format(all.total.prs), GitPullRequest],
    ['Completed reviews', count.format(all.total.reviews), CheckCheck],
    ['Recorded tokens', totalTokens(all.total), Cpu],
    ['Credits used', credits.format(all.total.credits), Coins],
  ] as const;
  return <>
    <dl className="grid grid-cols-2 gap-4 rounded-lg bg-muted/50 p-4 lg:grid-cols-4">
      {stats.map(([name, value, Icon]) => <div key={name}>
        <dt className="flex items-center gap-2 text-muted-foreground"><Icon className="hidden size-4 shrink-0 sm:block" />{name}</dt>
        <dd className="mt-1 break-words text-xl font-semibold tabular-nums">{value}</dd>
      </div>)}
    </dl>
    <div className="space-y-1">
      {(!current || order) && <p className="font-medium">
        {order ? (order.direct ? 'Redeemed' : order.paid ? 'Paid' : 'Amount due') : 'Qualifying project fees'}
        {' · '}{formatCurrency(billable * data.priceCents - (order?.discountCents ?? 0))} · {billable} billable {billable === 1 ? 'project' : 'projects'}
        {!!order?.discountCents && <> · {formatCurrency(order.discountCents)} off</>}
      </p>}
      <p className="text-muted-foreground">{data.activatedAt
        ? <>Only distinct PRs reviewed since billing started on {data.activatedAt.slice(0, 16).replace('T', ' ')} UTC count toward project fees.</>
        : 'Billing is inactive. Earlier reviews will stay free when you activate billing.'}</p>
    </div>
    {all.rows.length === 0 ? <p>No saved reviews or AI usage for this month.</p> : <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1" role="group" aria-label="Group usage by">
          {views.map(item => <Button key={item} size="sm" variant={view === item ? 'secondary' : 'ghost'}
            aria-pressed={view === item} onClick={() => setView(item)}>{item}</Button>)}
        </div>
        <select className="max-w-full rounded-md border bg-background p-2 sm:max-w-60" value={project}
          aria-label="Filter usage by project" onChange={e => setProject(e.target.value)}>
          <option value="">All projects</option>
          {all.rows.map(p => <option key={p.key} value={p.key}>{p.name}</option>)}
        </select>
      </div>
      {view === 'Members' && <p className="text-muted-foreground">
        Members are identified by the job they triggered. Automated reviews show the PR author and commands show the commenter when known.
        Each distinct PR is credited to its first completed review this month.
      </p>}
      <TokenChart rows={rows} />
      {rows.length === 0 ? <p>No AI usage recorded for this selection.</p> : <div className="overflow-x-auto" role="region" aria-label="Monthly usage breakdown" tabIndex={0}>
        <table className="w-full whitespace-nowrap text-right text-sm tabular-nums [&_td]:px-2 [&_th]:px-2 [&_th]:py-2">
          <caption className="sr-only">{view} ranked by recorded tokens</caption>
          <thead className="text-muted-foreground"><tr>
            <th className="text-left">{view}</th>
            <th>Tokens</th><th>Credits</th><th>Calls</th>
            {details ? <><th>Input</th><th>Output</th><th>Cached input</th><th>Reserved</th><th>Failed</th></> : <>
              {view !== 'AI keys' && <><th>PRs</th><th>Reviews</th></>}
              {view === 'Projects' && <><th>Eligible PRs</th><th>Fee</th></>}
            </>}
          </tr></thead>
          <tbody>{rows.map(row => <tr key={row.key} className="border-t">
            <th scope="row" className="max-w-56 whitespace-normal break-words text-left font-medium">{row.name}
              {row.source && <span className="block text-xs text-muted-foreground">{row.source}</span>}
            </th>
            <td className="font-medium">{totalTokens(row)}</td><td>{credits.format(row.credits)}</td><td>{row.calls}</td>
            {details ? <>
              <td>{tokens(row.inputTokens, row.inputReports)}</td><td>{tokens(row.outputTokens, row.outputReports)}</td>
              <td>{tokens(row.cachedTokens, row.cacheReports)}</td><td>{credits.format(row.reserved)}</td><td>{row.failed}</td>
            </> : <>
              {view !== 'AI keys' && <><td>{row.prs}</td><td>{row.reviews}</td></>}
              {view === 'Projects' && <><td>{row.eligible}</td><td>{formatCurrency(row.eligible >= data.threshold ? data.priceCents : 0)}</td></>}
            </>}
          </tr>)}</tbody>
        </table>
      </div>}
      {rows.length > 0 && <Button size="sm" variant="outline" aria-pressed={details} onClick={() => setDetails(!details)}>
        {details ? 'Show summary' : 'Show call details'}
      </Button>}
      <div className="space-y-1 text-muted-foreground">
        <p>{count.format(total.calls)} recorded calls · {totalTokens(total)} tokens · {credits.format(total.credits)} credits used · {credits.format(total.reserved)} reserved</p>
        {total.pending > 0 && <p>{total.pending} calls have no final result yet.</p>}
        <p>Tokens include reported input and output. Cached input is already included. A dash means unavailable.
          Imported reviews can lack token history.</p>
        {(total.inputReports < total.calls || total.outputReports < total.calls) && <p>
          Partial totals. Input was reported for {total.inputReports} of {total.calls} calls and output for {total.outputReports}.
        </p>}
      </div>
    </>}
  </>;
}
