import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface MetricProps {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  children?: ReactNode;
  onClick?: () => void;
}

export function Metric({ label, value, icon, children, onClick }: MetricProps) {
  const Container = onClick ? "button" : "div";
  return (
    <Container
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn(
        "min-w-0 bg-card p-4 text-left sm:px-5",
        onClick && "transition-colors hover:bg-muted focus-visible:-outline-offset-2",
      )}
    >
      <span className="flex items-center gap-2 text-[13px] font-medium text-muted-foreground [&>svg]:size-4">
        {icon}
        {label}
      </span>
      <strong className="mt-1.5 block text-2xl font-semibold tabular-nums tracking-tight">
        {value}
      </strong>
      {children}
    </Container>
  );
}

export function MetricGroup({ children, className }: { children: ReactNode; className: string }) {
  return (
    <div className={cn("ui-panel grid gap-px overflow-hidden bg-border", className)}>{children}</div>
  );
}
