import { PageHeader } from "@/components/ui/page-header";
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { billingApi } from '@/api_service/billing';
import { ChartColumn, CreditCard, ReceiptText, RefreshCw } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BillingMethods, Invoices } from './BillingRecords';
import { WorkspaceCreditPanel, CreditBalance } from './WorkspaceCreditPanel';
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

  const { refetch } = subscription;
  const act = useCallback(async (action: () => Promise<unknown>) => {
    setBusy(true); setError(null);
    try {
      await action();
      await Promise.all([refetch(), client.invalidateQueries({ queryKey: ['billing', slug, 'usage'] }),
        client.invalidateQueries({ queryKey: ['managed-models', slug] })]);
    } catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }, [client, refetch, slug]);

  useEffect(() => {
    if (new URLSearchParams(location.search).has('checkout') && !confirmed.current) {
      confirmed.current = true;
      void act(() => billingApi.sync(slug));
    }
  }, [slug, location.search, act]);

  const sub = subscription.data;
  if (!sub) return <div className="p-6 space-y-3">
    <p role="status">{subscription.isPending ? 'Loading billing…' : message(subscription.error)}</p>
    {subscription.isError && <Button onClick={() => subscription.refetch()}>Retry</Button>}
  </div>;
  const portal = () => act(async () => window.location.assign((await billingApi.createPortal(slug, billingUrl)).url));
  const checkout = (reference: string) => act(async () => {
    const session = await billingApi.createCheckout(slug, { reference, successUrl: billingUrl + '?checkout=complete' });
    window.location.assign(session.url);
  });
  const { projectBilling: project, usage } = sub;
  const unpaid = project?.orders.filter(order => order.month && !order.paid).length ?? 0;
  const hasPayments = !project || project.orders.some(order => order.paid && !order.direct);
  const canCancel = !sub.trialEndsAt && sub.status !== 'CANCELED';

  return <div className="app-page">
    <PageHeader title="Workspace billing" actions={
      <Button variant="outline" disabled={busy} onClick={() => act(() => billingApi.sync(slug))}>
        <RefreshCw /> Refresh billing
      </Button>
    } />
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {sub.paymentSyncError && <p role="alert" className="text-destructive">{sub.paymentSyncError}</p>}
    <Tabs defaultValue="usage" onValueChange={() => setCancel(false)}>
      <TabsList aria-label="Billing" className="h-auto gap-1 [&>button]:gap-2 [&>button]:px-2 [&>button]:text-xs sm:[&>button]:px-4 sm:[&>button]:text-sm [&_svg]:hidden [&_svg]:size-4 sm:[&_svg]:block">
        <TabsTrigger value="usage"><ChartColumn />Usage</TabsTrigger>
        <TabsTrigger value="invoices">
          <ReceiptText />Invoices
          {unpaid > 0 && <span className="rounded bg-primary/10 px-1.5 text-xs font-semibold text-primary">
            {unpaid}<span className="sr-only"> unpaid</span>
          </span>}
        </TabsTrigger>
        <TabsTrigger value="methods"><CreditCard />Billing methods</TabsTrigger>
      </TabsList>

      <TabsContent value="usage" forceMount className="mt-5 space-y-5 data-[state=inactive]:hidden">
        {project && sub.credits ? (
          <WorkspaceCreditPanel slug={slug} active={sub.active} data={project} balance={sub.credits}
            redeem={(code, bill, onSuccess) => act(async () => {
              await billingApi.redeem(slug, code, bill);
              onSuccess();
            })}
            activate={() => act(() => billingApi.activate(slug))} checkout={checkout} busy={busy} />
        ) : <>
          <Card>
            <CardHeader><CardTitle>Existing agreement · {formatTierName(sub.tier)}</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <p>{sub.status} · {sub.cancelAtPeriodEnd ? 'Ends' : 'Current period ends'} {formatDate(sub.currentPeriodEnd)}</p>
              <p className="text-sm text-muted-foreground">Existing terms apply until this agreement ends. Contact support to move to project billing.</p>
              {usage && <>
                <p>{usage.distinctPrs} PRs · {formatCurrency(usage.subtotalCents)} recorded</p>
                {usage.projects.map(item => <div key={item.projectId} className="space-y-1 text-sm">
                  <div className="flex justify-between gap-2">
                    <span className="break-all">{item.projectName}</span>
                    <span className="shrink-0 tabular-nums">{item.distinctPrs} PRs · {formatCurrency(item.subtotalCents)}</span>
                  </div>
                  <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-muted">
                    <div className="h-full bg-primary" style={{ width: (100 * item.distinctPrs / Math.max(1, usage.distinctPrs)) + '%' }} />
                  </div>
                </div>)}
              </>}
            </CardContent>
          </Card>
          {sub.credits && <CreditBalance balance={sub.credits} />}
        </>}
      </TabsContent>

      <TabsContent value="invoices" className="mt-5 space-y-5">
        <Invoices slug={slug} project={project} history={hasPayments} checkout={checkout} busy={busy} />
      </TabsContent>
      <TabsContent value="methods" className="mt-5 space-y-5">
        <BillingMethods slug={slug} project={!!project} portal={hasPayments ? portal : undefined} busy={busy} />
        {!project && (sub.prepaidCredits || sub.cancelAtPeriodEnd || canCancel) && <Card>
          <CardHeader><CardTitle>Manage agreement · {formatTierName(sub.tier)}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {sub.prepaidCredits && <Button disabled={busy} onClick={() => act(async () => window.location.assign(
                (await billingApi.topUpCredits(slug, billingUrl + '?checkout=complete')).url))}>Add prepaid credits</Button>}
              {sub.cancelAtPeriodEnd ? <Button disabled={busy} onClick={() => act(() => billingApi.reactivateSubscription(slug))}>Keep subscription</Button>
                : canCancel && <Button variant="outline" disabled={busy} onClick={() => setCancel(true)}>Cancel at renewal</Button>}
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
      </TabsContent>
    </Tabs>
  </div>;
}
