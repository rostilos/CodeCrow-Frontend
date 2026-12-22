import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface PageHeaderProps {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
  display?: boolean;
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  children,
  className,
  display,
}: PageHeaderProps) {
  return (
    <header className={cn("flex flex-wrap items-center justify-between gap-5", className)}>
      <div className="min-w-0 flex-1 basis-80">
        {eyebrow && <div className="ui-kicker mb-4">{eyebrow}</div>}
        <h1
          className={cn(
            "text-balance font-bold !tracking-[-.045em]",
            display
              ? "text-[clamp(2.15rem,4vw,3.65rem)] leading-[1.08]"
              : "text-[1.65rem] leading-tight sm:text-3xl",
          )}
        >
          {title}
        </h1>
        {description && (
          <div
            className={cn(
              "max-w-[68ch] text-pretty text-muted-foreground",
              display ? "mt-4 text-base leading-relaxed sm:text-lg" : "mt-1.5 text-sm leading-6",
            )}
          >
            {description}
          </div>
        )}
        {children}
      </div>
      {actions && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
