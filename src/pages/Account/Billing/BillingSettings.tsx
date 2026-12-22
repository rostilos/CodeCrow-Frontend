import { useEffect, useRef, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { billingApi } from '@/api_service/billing';
import { WorkspaceCreditPanel } from './WorkspaceCreditPanel';
import { usePermissions } from '@/hooks/usePermissions';
import { formatCurrency, formatDate, formatTierName } from '@/hooks/useSubscription';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

function message(error: unknown): string {
  return error && typeof error === 'object' && 'message' in error ? String(error.message) : 'Unable to complete the request. Refresh billing before attempting another payment.';
}

export default function BillingSettings() {
  const { workspaceSlug } = useParams();
  const { loading, isWorkspaceOwner } = usePermissions();
  if (loading || !workspaceSlug) return <p className="p-6" role="status">Loading billing…</p>;
  if (!isWorkspaceOwner()) return <p className="p-6">Only the workspace owner can view and manage billing.</p>;
  return <BillingPanel key={workspaceSlug} slug={workspaceSlug} />;
}

function BillingPanel({ slug }: { slug: string }) {
  const client = useQueryClient();
  const subscription = useQuery({ queryKey: ['billing', slug], queryFn: () => billingApi.getSubscription(slug), refetchInterval: 30000 });
  const location = useLocation();
  const confirmed = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cancel, setCancel] = useState(false);
  const billingUrl = window.location.origin + '/dashboard/' + slug + '/billing';

  async function act(action: () => Promise<unknown>) {
    setBusy(true); setError(null);
    try {
      await action();
      await Promise.all([subscription.refetch(), client.invalidateQueries({ queryKey: ['billing', slug, 'usage'] }),
        client.invalidateQueries({ queryKey: ['managed-models', slug] })]);
    } catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    if (new URLSearchParams(location.search).has('checkout') && !confirmed.current) {
      confirmed.current = true;
      void act(() => billingApi.sync(slug));
    }
  }, [slug, location.search]);

  const sub = subscription.data;
  if (!sub) return <div className="p-6 space-y-3">
    <p role="status">{subscription.isPending ? 'Loading billing…' : message(subscription.error)}</p>
    {subscription.isError && <Button onClick={() => subscription.refetch()}>Retry</Button>}
  </div>;
  const portal = () => act(async () => window.location.assign((await billingApi.createPortal(slug, billingUrl)).url));
  return <main className="mx-auto max-w-4xl space-y-5 p-6">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h1 className="text-3xl font-semibold">Workspace billing</h1>
      <Button variant="outline" disabled={busy} onClick={() => act(() => billingApi.sync(slug))}>Refresh billing</Button>
    </div>
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {sub.paymentSyncError && <p role="alert">{sub.paymentSyncError}</p>}
    {sub.projectBilling && sub.credits ? <>
      <WorkspaceCreditPanel slug={slug} active={sub.active} data={sub.projectBilling} balance={sub.credits} act={act} busy={busy} />
      {sub.projectBilling.orders.some(o => o.paid) && <Button variant="outline" disabled={busy} onClick={portal}>Payment details and receipts</Button>}
    </> : <Card>
      <CardHeader><CardTitle>Existing agreement · {formatTierName(sub.tier)}</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <p>{sub.status} · {sub.cancelAtPeriodEnd ? 'Ends' : 'Current period ends'} {formatDate(sub.currentPeriodEnd)}</p>
        <p>Existing terms apply until this agreement ends. Contact support to move to project billing.</p>
        {sub.credits && <p>{sub.credits.included - sub.credits.used - sub.credits.reserved} credits available</p>}
        {sub.usage && <p>{sub.usage.distinctPrs} PRs · {formatCurrency(sub.usage.subtotalCents)} recorded</p>}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={busy} onClick={portal}>Payment details and receipts</Button>
          {sub.prepaidCredits && <Button disabled={busy} onClick={() => act(async () => window.location.assign(
            (await billingApi.topUpCredits(slug, billingUrl + '?checkout=complete')).url))}>Add prepaid credits</Button>}
          {sub.cancelAtPeriodEnd ? <Button disabled={busy} onClick={() => act(() => billingApi.reactivateSubscription(slug))}>Keep subscription</Button>
            : !sub.trialEndsAt && sub.status !== 'CANCELED' && <Button variant="outline" disabled={busy} onClick={() => setCancel(true)}>Cancel at renewal</Button>}
        </div>
        {cancel && <div role="dialog" aria-label="Confirm cancellation" className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => act(async () => {
            await billingApi.cancelSubscription(slug, { immediate: false });
            setCancel(false);
          })}>Confirm cancellation</Button>
          <Button variant="outline" onClick={() => setCancel(false)}>Go back</Button>
        </div>}
      </CardContent>
    </Card>}
  </main>;
}
