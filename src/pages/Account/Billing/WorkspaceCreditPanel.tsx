import { useState, type ReactNode } from 'react';
import { Calculator, Wallet } from 'lucide-react';
import { MonthlyStatement } from './MonthlyStatement';
import { CROSS_LINKS } from '@/lib/domains';
import type { ProjectBilling, SubscriptionResponse } from '@/api_service/billing';
import { formatCurrency } from '@/hooks/useSubscription';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { qualifyingProjects } from './usage';

const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 6 });
type Balance = NonNullable<SubscriptionResponse['credits']>;
type Props = {
  slug: string; active: boolean; data: ProjectBilling; balance: Balance;
  redeem: (code: string, bill: string | undefined, onSuccess: () => void) => void;
  activate: () => void; checkout: (reference: string) => void; busy: boolean;
};

export function WorkspaceCreditPanel({ slug, active, data, balance, activate, checkout, redeem, busy }: Props) {
  const [redeemed, setRedeemed] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const { priceCents, packCredits, threshold, projects } = data;
  const price = formatCurrency(priceCents);
  const qualifying = qualifyingProjects(data);
  const month = data.month.slice(0, 7);
  return <>
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,25rem),1fr))] gap-5">
      <Card className="flex flex-col">
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <CardTitle>{active ? 'Estimated project fees' : 'Activate workspace billing'}</CardTitle>
          <span className="text-xs text-muted-foreground">{month} UTC</span>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col gap-4 text-sm">
          {active && <div className="space-y-3">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <strong className="text-3xl tracking-tight">{formatCurrency(qualifying * priceCents)}</strong>
              <span className="text-muted-foreground">{price} per active project</span>
            </div>
            <div aria-hidden="true" className="flex h-3 overflow-hidden rounded-full bg-muted">
              <span className="bg-primary" style={{ flexGrow: qualifying }} />
              <span className="bg-accent" style={{ flexGrow: projects.length - qualifying }} />
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-1">
              <span className="flex items-center gap-2"><span className="size-2.5 rounded-sm bg-primary" />{qualifying} active</span>
              <span className="flex items-center gap-2"><span className="size-2.5 rounded-sm bg-accent" />{projects.length - qualifying} below threshold</span>
            </div>
          </div>}
          <CardDescription>A project becomes active after {threshold} distinct PRs receive completed reviews in a UTC month.
            Repeat reviews count once. The owner pays through Creem after month-end.</CardDescription>
          {!active && <>
            <label className="flex items-start gap-2">
              <input type="checkbox" className="mt-1" checked={accepted} onChange={event => setAccepted(event.target.checked)} />
              I agree to pay {price} for each qualifying project at month-end, including projects using my own key.
            </label>
            <Button className="self-start" disabled={!accepted || busy} onClick={activate}>Activate workspace billing</Button>
          </>}
          <a href={CROSS_LINKS.pricing} className="mt-auto flex w-fit items-center gap-2 py-2 font-medium text-primary hover:underline">
            <Calculator className="size-4" />Monthly cost calculator
          </a>
        </CardContent>
      </Card>
      {active && <CreditBalance balance={balance}>
        <Button disabled={busy} onClick={() => checkout('credits-' + balance.included)}>
          Buy {number.format(packCredits)} credits · {price}
        </Button>
      </CreditBalance>}
    </div>
    {active && <Card data-nr-block="">
      <CardHeader>
        <CardTitle>Discount code</CardTitle>
        <CardDescription>Redeem a 100% code here for free credits or an unpaid bill. Enter partial discounts at Creem checkout.</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="flex flex-wrap gap-3" onChange={() => setRedeemed(false)} onSubmit={event => {
          event.preventDefault();
          const form = event.currentTarget;
          const fields = new FormData(form);
          const code = String(fields.get('code')).trim();
          if (code && !busy) redeem(code, String(fields.get('bill')) || undefined, () => {
            form.reset();
            setRedeemed(true);
          });
        }}>
          <Input name="code" aria-label="Discount code" placeholder="Enter 100% code" autoComplete="off"
            className="min-w-0 flex-1 basis-48" required maxLength={64} disabled={busy} />
          <select name="bill" aria-label="Apply discount to" disabled={busy} className="rounded-md border bg-background px-3 py-2 text-sm">
            <option value="">AI credits</option>
            {data.orders.filter(order => order.month && !order.paid).map(order =>
              <option key={order.reference} value={order.reference}>Project bill · {order.reference} · {formatCurrency(order.units * priceCents)}</option>)}
          </select>
          <Button type="submit" disabled={busy}>Redeem code</Button>
        </form>
        {redeemed && <p role="status" className="mt-3 text-sm text-success">Code redeemed. View the entry under Invoices.</p>}
      </CardContent>
    </Card>}
    <MonthlyStatement slug={slug} current={month} />
  </>;
}

export function CreditBalance({ balance, children }: { balance: Balance; children?: ReactNode }) {
  const { included, used, reserved } = balance;
  const available = Math.max(0, included - used - reserved);
  const total = available + used + reserved;
  const share = (value: number) => total ? 100 * value / total : 0;
  const ring = `conic-gradient(hsl(var(--success)) ${share(available)}%, hsl(var(--primary)) 0 ${share(available + used)}%, hsl(var(--accent)) 0)`;
  return <Card className="flex flex-col">
    <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
      <CardTitle>Shared AI credits</CardTitle>
      {children && <span className="text-xs text-muted-foreground">All time</span>}
    </CardHeader>
    <CardContent className="flex flex-1 flex-col gap-4 text-sm">
      <div className="flex flex-wrap items-center gap-5 sm:gap-7">
        <div aria-hidden="true" className="grid size-28 shrink-0 place-items-center rounded-full bg-muted p-3"
          style={{ backgroundImage: total ? ring : undefined }}>
          <div className="flex size-full flex-col items-center justify-center rounded-full bg-card">
            {total ? <>
              <strong className="text-xl tabular-nums">{Math.round(share(available))}%</strong>
              <span className="text-xs text-muted-foreground">available</span>
            </> : <Wallet className="size-6 text-muted-foreground" />}
          </div>
        </div>
        <dl className="min-w-36 flex-1 space-y-2 tabular-nums">
          <div className="flex items-center justify-between gap-2">
            <dt className="flex items-center gap-2"><span className="size-2.5 rounded-sm bg-success" />Available</dt>
            <dd className="break-all font-semibold">{number.format(available)}</dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="flex items-center gap-2"><span className="size-2.5 rounded-sm bg-primary" />Used</dt>
            <dd className="break-all font-semibold">{number.format(used)}</dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="flex items-center gap-2"><span className="size-2.5 rounded-sm bg-accent" />Reserved</dt>
            <dd className="break-all font-semibold">{number.format(reserved)}</dd>
          </div>
        </dl>
      </div>
      {children && <>
        <CardDescription>Managed AI reserves credits until the cost is confirmed. Unused credits carry over.
          Your own API key uses no credits.</CardDescription>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
          <span className="text-muted-foreground">{number.format(included)} received</span>
          {children}
        </div>
      </>}
    </CardContent>
  </Card>;
}
