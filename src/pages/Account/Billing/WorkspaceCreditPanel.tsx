import { useState } from 'react';
import { MonthlyStatement } from './MonthlyStatement';
import { CROSS_LINKS } from '@/lib/domains';
import { billingApi, type ProjectBilling, type SubscriptionResponse } from '@/api_service/billing';
import { formatCurrency, formatDate, useInvoices } from '@/hooks/useSubscription';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
type Props = {
  slug: string; active: boolean; data: ProjectBilling; balance: NonNullable<SubscriptionResponse['credits']>;
  act: (action: () => Promise<unknown>) => Promise<void>; busy: boolean;
};

export function WorkspaceCreditPanel({ slug, active, data, balance, act, busy }: Props) {
  const [accepted, setAccepted] = useState(false);
  const [showInvoices, setShowInvoices] = useState(false);
  const { orders, priceCents, packCredits, threshold } = data;
  const available = Math.max(0, balance.included - balance.used - balance.reserved);
  const price = formatCurrency(priceCents);
  const checkout = (reference: string) => act(async () => {
    const successUrl = window.location.origin + '/dashboard/' + slug + '/billing?checkout=complete';
    const session = await billingApi.createCheckout(slug, { reference, successUrl });
    window.location.assign(session.url);
  });
  const fees = orders.filter(order => order.month || order.paid);
  return <>
    <Card>
      <CardHeader>
        <CardTitle>{price} per active project per month</CardTitle>
        <CardDescription>
          A project is active after {threshold} distinct PRs receive completed reviews in one UTC calendar month.
          Repeat reviews of the same PR count once. There is no fee per developer.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm">The owner pays the project bill through Creem after month-end. This covers all members, reviews and QA tools.
          Choose your own API key or pay for managed AI separately with credits.</p>
        {!active && <>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={accepted} onChange={event => setAccepted(event.target.checked)} />
            I agree to pay {price} for each qualifying project at month-end, including projects using my own key.
          </label>
          <Button disabled={!accepted || busy} onClick={() => act(() => billingApi.activate(slug))}>Activate workspace billing</Button>
        </>}
        <a href={CROSS_LINKS.pricing} className="block text-sm text-primary underline underline-offset-4">Monthly cost calculator</a>
      </CardContent>
    </Card>
    <MonthlyStatement slug={slug} current={data.month.slice(0, 7)} />
    {active && <Card><CardHeader><CardTitle>Shared AI credits · all time</CardTitle>
      <CardDescription>Managed reviews, commands and QA use credits, even below the project threshold. Your own key uses zero credits.</CardDescription>
    </CardHeader><CardContent className="space-y-3">
      <strong className="text-2xl">{number.format(available)} available</strong>
      <p className="text-sm">{number.format(balance.used)} used · {number.format(balance.reserved)} reserved · {number.format(balance.included)} purchased</p>
      <p className="text-sm text-muted-foreground">Unused credits carry over. A call temporarily reserves credits until its cost is confirmed. If the balance runs low, add credits or switch to your own key in AI settings.</p>
      <Button disabled={busy} onClick={() => checkout('credits-' + balance.included)}>
        Buy {number.format(packCredits)} credits · {price}
      </Button>
    </CardContent></Card>}
    {fees.length > 0 && <Card><CardHeader><CardTitle>Bills and payments</CardTitle></CardHeader>
      <CardContent className="divide-y">{fees.map(order => <div key={order.reference} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
        <span>{order.month ? order.month.slice(0, 7) + ' · ' + order.units + ' active projects' : number.format(packCredits) + ' AI credits'}</span>
        <strong>{formatCurrency(order.units * priceCents)}</strong>
        {order.paid ? <span>Paid</span> : <Button disabled={busy} onClick={() => checkout(order.reference)}>Pay bill</Button>}
      </div>)}
      {orders.some(o => o.paid) && <div className="pt-3">
        <Button variant="outline" aria-expanded={showInvoices} onClick={() => setShowInvoices(!showInvoices)}>
          {showInvoices ? 'Hide invoice history' : 'View invoice history'}
        </Button>
        {showInvoices && <InvoiceHistory slug={slug} />}
      </div>}
      </CardContent>
    </Card>}
  </>;
}

function InvoiceHistory({ slug }: { slug: string }) {
  const { invoices, loading, error, loadMore, refetch } = useInvoices(slug);
  return <div className="mt-3 space-y-2 text-sm">
    {invoices?.invoices.map(item => <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-t py-2">
      <span>{formatDate(item.created)} · <span className="break-all">{item.number || item.id}</span></span>
      <span>{item.status} · {formatCurrency(item.amountPaid, item.currency)} paid</span>
    </div>)}
    {loading && <p role="status">Loading Creem transactions…</p>}
    {error && <p role="alert">Could not load invoices. <Button variant="outline" onClick={refetch}>Retry</Button></p>}
    {!loading && !error && invoices?.invoices.length === 0 && <p>No Creem transactions found.</p>}
    {!loading && invoices?.hasMore && <Button variant="outline" onClick={loadMore}>Load more invoices</Button>}
  </div>;
}
