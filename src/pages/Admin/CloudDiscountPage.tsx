import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, RefreshCw } from 'lucide-react';
import { discounts, type NewDiscount } from '@/api_service/admin/cloudDiscounts';
import { CodeCrowLogo } from '@/components/CodeCrowLogo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { AccountMenu } from '@/components/ui/account-menu';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useSiteAdmin } from '@/hooks/useSiteAdmin';
import { formatCurrency } from '@/hooks/useSubscription';
import { authUtils } from '@/lib/auth';
import { discountInventory } from './discountInventory';

const options = { gcTime: 0, retry: false, refetchOnWindowFocus: false };

export default function CloudDiscountPage() {
  const { isSiteAdmin } = useSiteAdmin();
  if (!isSiteAdmin) return <Navigate to="/workspace" replace />;
  return <>
    <header className="app-bar">
      <Link to="/workspace" aria-label="Back to workspaces"><CodeCrowLogo size="sm" /></Link>
      <div className="flex items-center gap-3"><ThemeToggle /><AccountMenu /></div>
    </header>
    <main data-nr-block="" className="app-page max-w-screen-2xl"><Inventory /></main>
  </>;
}

function Inventory() {
  const client = useQueryClient();
  const key = ['cloud-discounts', authUtils.getUser()?.id];
  const { data, isError, isFetching } = useQuery({ ...options, queryKey: key, queryFn: () => discounts.list() });
  const hosted = useQuery({ ...options, queryKey: [...key, 'creem'], queryFn: () => discounts.hosted() });
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState('');
  const rows = data ? discountInventory(data, hosted.isError ? undefined : hosted.data) : [];
  const current = rows.find(row => row.id === selected);
  const history = useQuery({ ...options, queryKey: [...key, 'usage', selected],
    queryFn: () => discounts.usage(selected), enabled: !!current });
  const visible = rows.filter(row => row.code.toLowerCase().includes(filter.toLowerCase()));
  const refresh = () => client.invalidateQueries({ queryKey: key });

  async function save(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
      setCreating(false);
    } catch (e) {
      setError(e && typeof e === 'object' && 'message' in e ? String(e.message) : 'Request interrupted. Check the code status.');
    } finally {
      await refresh();
      setBusy(false);
    }
  }

  return <>
    <PageHeader eyebrow={data ? 'Cloud administration · ' + (data.testMode ? 'Test mode' : 'Live') : 'Cloud administration'}
      title="Discount codes" description="Track redemptions for AI credits and monthly project bills."
      actions={<>
        <Button variant="outline" size="icon-sm" disabled={isFetching || hosted.isFetching || busy}
          aria-label="Refresh discounts" onClick={refresh}><RefreshCw /></Button>
        <Button onClick={() => { setCreating(!creating); setError(''); }} disabled={!data || busy}>
          {!creating && <Plus />}{creating ? 'Cancel' : 'New code'}
        </Button>
      </>} />
    {isError && <p role="alert">Could not refresh Cloud discounts. Check site admin access.</p>}
    {hosted.isError && <p role="alert">Creem is unavailable. Showing saved Cloud records only. Hosted status and totals may be outdated.</p>}
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {data && !isError && <>
      {creating && <CreateCode busy={busy} pack={data.packCredits} submit={request => save(() => discounts.create(request))} />}
      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 space-y-0">
          <CardTitle>All codes ({rows.length})</CardTitle>
          <Input aria-label="Find a code" className="sm:max-w-60" type="search" placeholder="Find a code" value={filter}
            onChange={e => setFilter(e.target.value)} />
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader><TableRow>
              {['Code', 'Offer', 'Status', 'Uses / limit', 'Cloud savings', 'Actions'].map(label =>
                <TableHead key={label}>{label}</TableHead>)}
            </TableRow></TableHeader>
            <TableBody>{visible.map(row => <TableRow key={row.id} data-state={selected === row.id ? 'selected' : undefined}>
              <TableCell><strong className="font-mono break-all">{row.code}</strong>
                <div className="text-xs text-muted-foreground">{row.direct ? 'In Billing' : 'Creem checkout'}</div></TableCell>
              <TableCell>{row.offer} · {row.product}
                {row.workspace && <div className="text-xs">Workspace #{row.workspace}</div>}</TableCell>
              <TableCell><span className={row.state === 'ACTIVE' ? 'text-success' : 'text-muted-foreground'}>{row.state}</span>
                {row.expires && <div className="text-xs">Expires {new Date(row.expires).toLocaleString()}</div>}</TableCell>
              <TableCell>{row.storeUses ?? row.uses} / {row.limit ?? '∞'}
                <div className="text-xs text-muted-foreground">{row.uses} in Cloud · {row.workspaces} {row.workspaces === 1 ? 'workspace' : 'workspaces'}</div>
              </TableCell>
              <TableCell>{formatCurrency(row.savings)}</TableCell>
              <TableCell><div className="flex flex-wrap gap-1">
                <Button size="sm" variant="outline" aria-expanded={selected === row.id}
                  onClick={() => setSelected(row.id === selected ? '' : row.id)}>Usage</Button>
                {row.localId && (row.state === 'CREATING' || row.state === 'DISABLING') &&
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => save(() => discounts.change(row.localId!, 'check'))}>Check Creem</Button>}
                {row.canDisable && <Button size="sm" variant="ghost" disabled={busy} onClick={() => {
                  if (window.confirm('Disable ' + row.code + (row.direct ? '?' : ' and delete it in Creem?') + ' Past redemptions will be kept.'))
                    void save(() => discounts.change(row.localId!, 'disable'));
                }}>Disable</Button>}
              </div></TableCell>
            </TableRow>)}</TableBody>
          </Table>
          {!visible.length && <p role="status" className="py-5 text-sm">{hosted.isPending ? 'Loading discounts…' : 'No matching codes.'}</p>}
          <p className="mt-4 text-xs text-muted-foreground">Creem counts uses across the store. Cloud counts settled workspace orders.
            Manage codes created outside Cloud in Creem.</p>
        </CardContent>
      </Card>
      {current && <Card>
        <CardHeader><CardTitle>Redemptions · {current.code}</CardTitle></CardHeader>
        <CardContent>
          {history.isError ? <p role="alert">Could not load redemptions.</p> : history.isPending ? <p role="status">Loading…</p>
            : !history.data.length ? <p>No settled Cloud orders for this code.</p> : <Table>
              <TableHeader><TableRow>
                {['Redeemed', 'Workspace', 'Purchase', 'Channel / order', 'Saved', 'Net before tax'].map(label =>
                  <TableHead key={label}>{label}</TableHead>)}
              </TableRow></TableHeader>
              <TableBody>{history.data.map(item => <TableRow key={item.workspace_id + '/' + item.reference}>
                <TableCell>{new Date(item.paid_at).toLocaleString()}</TableCell>
                <TableCell>{item.workspace_name ?? 'Deleted workspace'} #{item.workspace_id}</TableCell>
                <TableCell>{item.bill_month ? item.reference + ' · ' + item.units + ' project(s)'
                  : (item.units * data.packCredits).toLocaleString() + ' AI credits'}</TableCell>
                <TableCell>{item.paid_order_id ? 'Creem · ' + item.paid_order_id : 'Workspace billing'}</TableCell>
                <TableCell>{formatCurrency(item.discount_cents)}</TableCell>
                <TableCell>{formatCurrency(item.net_cents)}</TableCell>
              </TableRow>)}</TableBody>
            </Table>}
        </CardContent>
      </Card>}
    </>}
  </>;
}

function CreateCode({ busy, pack, submit }: { busy: boolean; pack: number; submit: (request: NewDiscount) => void }) {
  const [percentage, setPercentage] = useState('100');
  const [product, setProduct] = useState<'CREDITS' | 'PROJECT'>('CREDITS');
  const direct = Number(percentage) === 100;
  return <Card>
    <CardHeader><CardTitle>New discount</CardTitle></CardHeader>
    <CardContent>
      <form onSubmit={event => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        submit({
          code: String(fields.get('code')).trim().toUpperCase(), product, percentage: Number(percentage),
          maxUses: Number(fields.get('limit')), packs: Number(fields.get('packs')) || undefined,
          workspaceId: Number(fields.get('workspace')) || undefined,
          expiresAt: fields.get('expiry') ? new Date(String(fields.get('expiry'))).toISOString() : undefined,
        });
      }}>
        <fieldset disabled={busy} className="grid gap-4 text-sm sm:grid-cols-2 xl:grid-cols-4 [&_label]:space-y-2">
          <label>Code<Input name="code" placeholder="WELCOME" autoComplete="off" required maxLength={64} pattern="[A-Za-z0-9_\\-]+" /></label>
          <label>Product<select className="ui-field block h-10 w-full" value={product}
            onChange={e => setProduct(e.target.value as NewDiscount['product'])}>
            <option value="CREDITS">AI credits</option><option value="PROJECT">Monthly project bill</option>
          </select></label>
          <label>Discount (%)<Input type="number" min={1} max={100} required value={percentage} onChange={e => setPercentage(e.target.value)} /></label>
          <label>Maximum uses<Input name="limit" type="number" min={1} required defaultValue={1} /></label>
          {direct && product === 'CREDITS' && <label>Packs of {pack.toLocaleString()} credits<Input name="packs" type="number" min={1} required defaultValue={1} /></label>}
          {direct && <label>Workspace ID (optional)<Input name="workspace" type="number" min={1} placeholder="Any workspace" /></label>}
          <label>Expires (local time, optional)<Input name="expiry" type="datetime-local" /></label>
        </fieldset>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">{direct
            ? 'Owners redeem once per workspace in Billing. No payment is required.'
            : 'Anyone with this code can use it for the selected product at Creem checkout.'}</p>
          <Button type="submit" disabled={busy}>{direct ? 'Create code' : 'Create in Creem'}</Button>
        </div>
      </form>
    </CardContent>
  </Card>;
}
