import { Activity, CheckCircle2, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { severities, severityStyle, type Severity } from "./severity";

interface IssueSummaryProps {
  total: number;
  counts: Record<Severity, number>;
  resolved: number;
  onAll?: () => void;
  onSeverity?: (severity: Severity) => void;
  onResolved?: () => void;
}

function IssueCount({ label, value, Icon, color, onClick }: {
  label: string;
  value: number;
  Icon: LucideIcon;
  color: string;
  onClick?: () => void;
}) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      style={{ color }}
      className={cn(
        "ui-panel flex flex-col items-start gap-2 p-3 text-left sm:p-4",
        onClick && "transition-colors hover:border-current focus-visible:border-current",
      )}
    >
      <span className="flex w-full items-center justify-between gap-1 text-xs font-semibold min-[360px]:text-[13px]">
        {label}
        <span className="issue-tint grid size-7 shrink-0 place-items-center rounded-lg min-[360px]:size-8">
          <Icon aria-hidden="true" className="size-[18px]" />
        </span>
      </span>
      <strong className="mt-auto text-3xl font-semibold leading-none tracking-tight tabular-nums">{value}</strong>
    </Tag>
  );
}

export function IssueSummary({ total, counts, resolved, onAll, onSeverity, onResolved }: IssueSummaryProps) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      <IssueCount label="Open issues" Icon={Activity} color="hsl(var(--foreground))" value={total} onClick={onAll} />
      {severities.map(severity => (
        <IssueCount
          key={severity}
          {...severityStyle[severity]}
          value={counts[severity]}
          onClick={onSeverity && (() => onSeverity(severity))}
        />
      ))}
      <IssueCount label="Resolved" Icon={CheckCircle2} color="hsl(var(--success))" value={resolved} onClick={onResolved} />
    </div>
  );
}

export function SeverityDistribution({ counts }: Pick<IssueSummaryProps, "counts">) {
  const total = severities.reduce((sum, severity) => sum + counts[severity], 0);
  return (
    <div>
      <div className="mb-5 flex h-3 gap-0.5 overflow-hidden rounded bg-muted" aria-hidden="true">
        {severities.map(key => counts[key] > 0 && (
          <span key={key} style={{ flex: counts[key], backgroundColor: severityStyle[key].color }} />
        ))}
      </div>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
        {severities.map(key => (
          <div key={key} className="flex items-center justify-between gap-1">
            <dt className="flex items-center gap-2">
              <span className="size-2.5 rounded-sm" style={{ backgroundColor: severityStyle[key].color }} />
              {severityStyle[key].label}
            </dt>
            <dd className="font-semibold tabular-nums">
              {total ? Math.round(counts[key] * 100 / total) + "%" : "—"}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
