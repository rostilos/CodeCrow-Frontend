import type { ComponentType, ReactNode } from "react";
import { cn } from "@/lib/utils";

interface SettingsItem {
  id: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  danger?: boolean;
  status?: ReactNode;
}

interface SettingsLayoutProps {
  items: SettingsItem[];
  active: string;
  onSelect: (id: string) => void;
  children: ReactNode;
}

export function SettingsLayout({ items, active, onSelect, children }: SettingsLayoutProps) {
  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[14rem_minmax(0,1fr)]">
      <nav
        aria-label="Settings"
        className="flex gap-1 overflow-auto pb-1 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:flex-col"
      >
        {items.map(({ id, label, icon: Icon, danger, status }) => (
          <button
            key={id}
            aria-current={active === id ? "page" : undefined}
            onClick={() => onSelect(id)}
            className={cn(
              "ui-nav-link shrink-0 text-left text-[13px] lg:shrink",
              danger &&
                "!text-destructive hover:bg-destructive/5 aria-[current=page]:!bg-destructive/10",
            )}
          >
            <Icon className="size-4 shrink-0" />
            <span className="flex-1">{label}</span>
            {status}
          </button>
        ))}
      </nav>
      <div className="min-w-0 [&>.app-page]:p-0 [&>.app-form]:p-0">{children}</div>
    </div>
  );
}
