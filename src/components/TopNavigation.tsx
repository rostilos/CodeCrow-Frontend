import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Menu, PanelLeft, Search, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { CodeCrowLogo } from "@/components/CodeCrowLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { WorkspaceSwitcher } from "@/components/WorkspaceSwitcher";
import { useWorkspaceRoutes, ROUTES } from "@/hooks/useWorkspaceRoutes";
import { FEATURES } from "@/config/features";
import { useSiteAdmin } from "@/hooks/useSiteAdmin";
import { AccountMenu } from "./ui/account-menu";

interface TopNavigationProps {
  navigation?: ReactNode;
  onSearchClick?: () => void;
}

export function TopNavigation({ navigation, onSearchClick }: TopNavigationProps) {
  const navigate = useNavigate();
  const routes = useWorkspaceRoutes();
  const { isSiteAdmin } = useSiteAdmin();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const saved = localStorage.getItem("currentWorkspaceSlug");
  const logo = (
    <button onClick={() => navigate(saved ? ROUTES.PROJECTS(saved) : "/workspace")}>
      <CodeCrowLogo size="sm" />
    </button>
  );

  return (
    <>
      {navigation && expanded && (
        <aside className="fixed inset-y-0 left-0 hidden w-56 flex-col border-r bg-card xl:flex">
          <div className="flex h-16 shrink-0 items-center border-b px-6">{logo}</div>
          {navigation}
        </aside>
      )}
      <header className="app-bar">
        <div className="flex min-w-0 items-center gap-2 sm:gap-4">
          {navigation ? (
            <>
              <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
                <SheetTrigger asChild>
                  <Button
                    className="xl:hidden"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Open navigation"
                  >
                    <Menu />
                  </Button>
                </SheetTrigger>
                <SheetContent side="left" className="flex w-64 flex-col gap-0 p-0">
                  <SheetTitle className="border-b p-5 text-left">CodeCrow</SheetTitle>
                  <div
                    className="flex min-h-0 flex-1 flex-col"
                    onClick={(event) => {
                      if ((event.target as Element).closest("a")) setMobileOpen(false);
                    }}
                  >
                    {navigation}
                  </div>
                </SheetContent>
              </Sheet>
              <Button
                variant="ghost"
                size="icon-sm"
                className="hidden xl:inline-flex"
                aria-label="Toggle navigation"
                aria-expanded={expanded}
                onClick={() => setExpanded(!expanded)}
              >
                <PanelLeft />
              </Button>
              <WorkspaceSwitcher />
            </>
          ) : (
            logo
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1 sm:gap-3">
          {onSearchClick && (
            <Button
              variant="ghost"
              size="sm"
              className="px-2 text-muted-foreground sm:w-56 sm:justify-start sm:border sm:bg-background"
              onClick={onSearchClick}
              aria-label="Search CodeCrow"
            >
              <Search />
              <span className="hidden sm:inline">Search</span>
              <kbd className="ml-auto hidden rounded border bg-card px-1.5 py-0.5 font-mono text-xs sm:inline">
                Ctrl K
              </kbd>
            </Button>
          )}
          {!navigation && FEATURES.INSTANCE_ADMIN && isSiteAdmin && (
            <Button
              variant="outline"
              size="sm"
              className="hidden sm:inline-flex"
              onClick={() => navigate("/admin/settings")}
            >
              <Shield />
              Admin
            </Button>
          )}
          <ThemeToggle />
          <AccountMenu settingsUrl={routes.userSettings()} />
        </div>
      </header>
    </>
  );
}
