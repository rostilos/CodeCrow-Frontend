import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, RefreshCw } from 'lucide-react';
import { adminSettingsService } from '@/api_service/admin/adminSettingsService';
import type { CloudUsage } from '@/api_service/admin/adminSettings.interface';
import { CodeCrowLogo } from '@/components/CodeCrowLogo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { AccountMenu } from '@/components/ui/account-menu';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useSiteAdmin } from '@/hooks/useSiteAdmin';
import { authUtils } from '@/lib/auth';
import { breakdown, type Scope } from './cloudUsage';

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 6 });
const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 });
const usd = (value: number | null) => value == null ? '—' : value > 0 && value < 0.000001 ? '<$0.000001' : money.format(value);
const count = (value: number | null) => value == null ? '—' : number.format(value);

export default function CloudUsagePage() {
  const { isSiteAdmin } = useSiteAdmin();
  const current = new Date().toISOString().slice(0, 7);
  const [month, setMonth] = useState(current);
  const { data, isPending, isFetching, isError, refetch } = useQuery({
    queryKey: ['cloud-usage', authUtils.getUser()?.id, month],
    queryFn: () => adminSettingsService.getCloudUsage(month),
    enabled: isSiteAdmin, retry: false, gcTime: 0,
  });
  if (!isSiteAdmin) return <Navigate to="/workspace" replace />;
  return <>
    <header className="app-bar">
      <Link to="/workspace" aria-label="Back to workspaces"><CodeCrowLogo size="sm" /></Link>
      <div className="flex items-center gap-3"><ThemeToggle /><AccountMenu /></div>
    </header>
    <main data-nr-block="" className="app-page max-w-screen-2xl">
      <PageHeader eyebrow="Cloud administration" title="Cloud AI spend"
        description="Managed reviews, commands and QA. Customer-owned keys are excluded."
        actions={<>
          <label className="text-sm">UTC month
            <input className="ml-2 rounded-md border bg-background px-2 py-1" type="month" max={current} value={month}
              onChange={e => { if (e.target.validity.valid && e.target.value) setMonth(e.target.value); }} />
          </label>
          <Button variant="outline" size="icon-sm" aria-label="Refresh spend" disabled={isFetching} onClick={() => refetch()}>
            <RefreshCw className={isFetching ? 'animate-spin' : ''} />
          </Button>
        </>} />
      {isPending ? <p role="status">Loading spend…</p>
        : isError || !Array.isArray(data) ? <p role="alert">Spend is unavailable. Check site admin access and refresh.</p>
        : data.length ? <Report key={month} data={data} /> : <p>No managed AI usage recorded this month.</p>}
    </main>
  </>;
}

function Report({ data }: { data: CloudUsage[] }) {
  const [details, setDetails] = useState(false);
  const [provider, setProvider] = useState('');
  const [workspace, setWorkspace] = useState<Scope>();
  const [project, setProject] = useState<Scope>();
  const providers = [...new Set(data.map(row => row.provider ?? 'Unknown'))].sort();
  const { items, total } = breakdown(data, provider, workspace, project);
  const stats = [
    ['Confirmed spend', usd(total.confirmed), 'Provider receipts and reconciled charges'],
    ['Estimated spend', usd(total.estimated_cost_usd), 'Additional usage at saved catalog rates'],
    ['Settled credits', count(total.settled_credits), 'Debited from customer balances'],
    ['Recorded calls', count(total.invocations), count(total.failed) + ' failed · ' + count(total.incomplete) + ' incomplete'],
  ];
  return <>
    <div className="app-toolbar text-sm">
      <nav aria-label="Spend breakdown" className="flex flex-wrap items-center gap-2 break-all">
        <button className="font-medium hover:underline" onClick={() => { setWorkspace(undefined); setProject(undefined); }}>All workspaces</button>
        {workspace && <><ChevronRight className="size-4" />
          <button className="font-medium hover:underline" onClick={() => setProject(undefined)}>{workspace.name} #{workspace.id}</button></>}
        {project && <><ChevronRight className="size-4" /><span>{project.name} #{project.id}</span></>}
      </nav>
      <select aria-label="Filter by provider" value={provider} onChange={e => setProvider(e.target.value)}
        className="rounded-md border bg-background p-2">
        <option value="">All providers</option>
        {providers.map(p => <option key={p}>{p}</option>)}
      </select>
    </div>
    {!items.length ? <p>No managed AI usage for this selection.</p> : <>
      <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {stats.map(([label, value, note]) => <Card key={label} className="p-3 sm:p-5">
          <dt className="text-sm font-medium">{label}</dt>
          <dd className="mt-2 break-words text-lg font-semibold tabular-nums sm:text-2xl">{value}</dd>
          <dd className="mt-1 text-xs text-muted-foreground">{note}</dd>
        </Card>)}
      </dl>
      {(total.unknown_cost_calls > 0 || total.unreported_holds > 0) &&
        <p role="status" className="rounded-lg border border-warning/50 bg-warning/10 p-3 text-sm">
          Spend is partial. {count(total.unknown_cost_calls)} {total.unknown_cost_calls === 1 ? 'call has' : 'calls have'} no cost record.
          {' '}{count(total.unreported_holds)} unresolved {total.unreported_holds === 1 ? 'hold has' : 'holds have'} no call record.
        </p>}
      <Card className="overflow-hidden">
        <div className="app-toolbar p-4">
          <h2 className="font-semibold">{project ? 'Models and operations' : workspace ? 'Projects' : 'Workspaces'}</h2>
          <Button variant="outline" size="sm" aria-pressed={details} onClick={() => setDetails(!details)}>
            {details ? 'Show spend' : 'Show token details'}
          </Button>
        </div>
        <Table className="whitespace-nowrap text-right [&_th]:text-right">
          <TableHeader><TableRow>
            <TableHead className="!text-left">{project ? 'Model and operation' : workspace ? 'Project' : 'Workspace'}</TableHead>
            {(details ? ['Input', 'Output', 'Cached input', 'Cache writes', 'Calls', 'Failed', 'Incomplete']
              : ['Confirmed', 'Estimated', 'Credits', 'Calls', 'Cost unknown', 'Holds only'])
              .map(title => <TableHead key={title}>{title}</TableHead>)}
          </TableRow></TableHeader>
          <TableBody>
            {items.map(row => <TableRow key={row.key}>
              <TableCell className="min-w-40 max-w-64 whitespace-normal break-words text-left font-medium">
                {project ? row.name : <button className="text-left text-primary hover:underline"
                  onClick={() => workspace ? setProject(row) : setWorkspace(row)}>{row.name} ›</button>}
                <span className="block text-xs font-normal text-muted-foreground">{row.detail}</span>
              </TableCell>
              {details ? [row.reported_input_tokens, row.reported_output_tokens, row.cached_input_tokens,
                row.cache_write_tokens, row.invocations, row.failed, row.incomplete].map((value, i) =>
                <TableCell key={i}>{count(value)}</TableCell>) : <>
                <TableCell className="font-semibold">{usd(row.confirmed)}</TableCell>
                <TableCell>{usd(row.estimated_cost_usd)}</TableCell>
                <TableCell>{count(row.settled_credits)}</TableCell>
                <TableCell>{count(row.invocations)}</TableCell>
                <TableCell>{count(row.unknown_cost_calls)}</TableCell>
                <TableCell>{count(row.unreported_holds)}</TableCell>
              </>}
            </TableRow>)}
          </TableBody>
        </Table>
      </Card>
      <div className="space-y-1 text-sm text-muted-foreground">
        <p>Provider receipts {usd(total.provider_cost_usd)} · Manually reconciled {usd(total.reconciled_cost_usd)} · {count(total.unknown_token_calls)} {total.unknown_token_calls === 1 ? 'call' : 'calls'} missing token counts</p>
        <p>A dash means unavailable. Input includes cache reads and writes. Failed calls can incur charges. Compare totals with provider invoices before calculating margins.</p>
      </div>
    </>}
  </>;
}
