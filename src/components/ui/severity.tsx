import { AlertTriangle, CircleAlert, Info, ArrowDown } from "lucide-react";
import { Badge } from "./badge";

export const severities = ["HIGH", "MEDIUM", "LOW", "INFO"] as const;
export type Severity = (typeof severities)[number];

export const severityStyle = {
  HIGH: { label: "High", Icon: AlertTriangle, color: "hsl(var(--destructive))" },
  MEDIUM: { label: "Medium", Icon: CircleAlert, color: "hsl(var(--warning))" },
  LOW: { label: "Low", Icon: ArrowDown, color: "hsl(var(--accent))" },
  INFO: { label: "Info", Icon: Info, color: "hsl(var(--issue-info))" },
};

export function severityColor(severity: string) {
  const key = severity.toUpperCase();
  return severityStyle[key === "CRITICAL" ? "HIGH" : key as Severity]?.color ?? "hsl(var(--muted-foreground))";
}

export function SeverityBadge({ severity, count }: { severity: string; count?: number }) {
  return (
    <Badge
      variant="outline"
      className="shrink-0 gap-1 issue-tint capitalize tabular-nums"
      style={{ color: severityColor(severity) }}
    >
      {count !== undefined && <span>{count}</span>}
      {severity.toLowerCase()}
    </Badge>
  );
}
