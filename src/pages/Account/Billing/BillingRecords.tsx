import { CreditCard, ExternalLink, ReceiptText } from 'lucide-react';
import type { ProjectBilling } from '@/api_service/billing';
import { formatCurrency, formatDate, useInvoices, usePaymentMethods } from '@/hooks/useSubscription';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export function Invoices({ slug, project, history, checkout, busy }: {
  slug: string; project: ProjectBilling | null; history: boolean; checkout: (reference: string) => void; busy: boolean;
}) {
  const orders = project?.orders.filter(order => order.month || order.paid) ?? [];
  return <>
    {project && <Card>
      <CardHeader><CardTitle>Bills and payments</CardTitle></CardHeader>
      <CardContent className="divide-y text-sm">
        {!orders.length && <p className="text-muted-foreground">No bills or credit purchases yet. Project bills appear after the UTC month ends.</p>}
        {orders.map(order => <div key={order.reference} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <span className="flex items-center gap-3">
            <ReceiptText className="size-4 shrink-0 text-muted-foreground" />
            {order.month ? order.month.slice(0, 7) + ' · ' + order.units + (order.units === 1 ? ' active project' : ' active projects')
              : (project.packCredits * order.units).toLocaleString() + ' AI credits'}
          </span>
          <div className="flex flex-wrap items-center gap-3">
            {order.discountCents > 0 && <span className="text-muted-foreground">{formatCurrency(order.discountCents)} off</span>}
            <strong className="tabular-nums">{formatCurrency(order.units * project.priceCents - (order.discountCents ?? 0))}</strong>
            {order.paid ? <span className="w-20 text-center font-medium text-success">{order.direct ? 'Redeemed' : 'Paid'}</span>
              : <Button size="sm" className="w-20" disabled={busy} onClick={() => checkout(order.reference)}>Pay bill</Button>}
          </div>
        </div>)}
      </CardContent>
    </Card>}
    {history && <InvoiceHistory slug={slug} />}
  </>;
}

function InvoiceHistory({ slug }: { slug: string }) {
  const { invoices, loading, error, loadMore, refetch } = useInvoices(slug);
  return <Card>
    <CardHeader><CardTitle>Invoice history</CardTitle></CardHeader>
    <CardContent className="space-y-3 text-sm">
      <div className="divide-y">
        {invoices?.invoices.map(item => <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
          <span>{formatDate(item.created)} · <span className="break-all">{item.number || item.id}</span></span>
          <span className="tabular-nums">{item.status} · {formatCurrency(item.amountPaid, item.currency)} paid</span>
        </div>)}
      </div>
      {loading && <p role="status">Loading transactions…</p>}
      {error && <p role="alert">Could not load invoices. <Button variant="outline" onClick={refetch}>Retry</Button></p>}
      {!loading && !error && invoices?.invoices.length === 0 && <p>No transactions found.</p>}
      {!loading && invoices?.hasMore && <Button variant="outline" onClick={loadMore}>Load more invoices</Button>}
    </CardContent>
  </Card>;
}

export function BillingMethods({ slug, project, portal, busy }: {
  slug: string; project: boolean; portal?: () => void; busy: boolean;
}) {
  return <Card>
    <CardHeader><CardTitle>Payment methods</CardTitle></CardHeader>
    <CardContent className="space-y-4 text-sm">
      {project ? <p className="text-muted-foreground">Creem handles payment details at checkout. {portal
        ? 'Use the Creem portal to view payment details and receipts.'
        : 'The portal becomes available after your first bill payment or credit purchase.'}</p>
        : <SavedMethods slug={slug} />}
      {portal && <Button disabled={busy} onClick={portal}>Payment details and receipts <ExternalLink /></Button>}
    </CardContent>
  </Card>;
}

function SavedMethods({ slug }: { slug: string }) {
  const { methods, loading, error, refetch } = usePaymentMethods(slug);
  if (loading) return <p role="status">Loading payment methods…</p>;
  if (error) return <p role="alert">Could not load payment methods. <Button variant="outline" onClick={refetch}>Retry</Button></p>;
  if (!methods.length) return <p className="text-muted-foreground">Check the provider portal for payment details.</p>;
  return <ul className="divide-y">{methods.map(method => (
    <li key={method.id} className="flex flex-wrap items-center gap-3 py-3">
      <CreditCard className="size-5 text-muted-foreground" />
      <span className="font-medium capitalize">{method.brand} •••• {method.last4}</span>
      {method.isDefault && <span className="text-success">Default</span>}
      <span className="ml-auto text-muted-foreground">Expires {String(method.expMonth).padStart(2, '0')}/{method.expYear}</span>
    </li>
  ))}</ul>;
}
