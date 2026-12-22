import { CloudSubscriptionNotice } from "@/components/CloudSubscriptionNotice";
import { useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Activity,
  BookOpen,
  Code,
  User,
  Brain,
  GitBranch,
  Users,
  FileCode,
  Rocket,
  Settings as SettingsIcon,
  Shield,
  CreditCard,
  Zap,
} from "lucide-react";
import { authUtils } from "@/lib/auth";
import { usePermissions } from "@/hooks/usePermissions";
import { TopNavigation } from "@/components/TopNavigation";
import { useMonitoringAccess } from "@/features/workspace-monitoring/monitoringApi";
import { useWorkspaceSlug, useWorkspaceRoutes } from "@/hooks/useWorkspaceRoutes";
import { CROSS_LINKS } from "@/lib/domains";
import { FEATURES } from "@/config/features";
import { useSiteAdmin } from "@/hooks/useSiteAdmin";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";

export default function DashboardLayout() {
  const navigate = useNavigate();
  const { canManageWorkspace } = usePermissions();
  const { isSiteAdmin } = useSiteAdmin();
  const [searchOpen, setSearchOpen] = useState(false);
  const routes = useWorkspaceRoutes();

  useEffect(() => {
    if (!authUtils.isAuthenticated()) {
      navigate("/login");
    }
  }, [navigate]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setSearchOpen((open) => !open);
      }
    };

    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, []);

  const monitoring = useMonitoringAccess(useWorkspaceSlug());
  const searchItems = [
    {
      title: "Projects",
      url: routes.projects(),
      icon: Code,
      group: "Workspace",
    },
    ...(!monitoring.isError && monitoring.data
      ? [{ title: "Monitoring", url: routes.monitoring(), icon: Activity, group: "Workspace" }]
      : []),
    {
      title: "User Settings",
      url: routes.userSettings(),
      icon: User,
      group: "Account",
    },
    ...(canManageWorkspace()
      ? [
          {
            title: "AI Connections",
            url: routes.aiSettings(),
            icon: Brain,
            group: "Settings",
          },
          {
            title: "VCS Connections",
            url: routes.hostingSettings(),
            icon: GitBranch,
            group: "Settings",
          },
          {
            title: "Quality Gates",
            url: routes.qualityGates(),
            icon: Shield,
            group: "Settings",
          },
          {
            title: "Task Management",
            url: routes.taskSettings(),
            icon: Zap,
            group: "Settings",
          },
          // Only show billing in search if feature is enabled
          ...(FEATURES.BILLING
            ? [
                {
                  title: "Billing",
                  url: routes.billingSettings(),
                  icon: CreditCard,
                  group: "Settings",
                },
              ]
            : []),
          {
            title: "Workspace Settings",
            url: routes.workspaceSettings(),
            icon: Users,
            group: "Settings",
          },
        ]
      : []),
    ...(FEATURES.INSTANCE_ADMIN && isSiteAdmin
      ? [
          {
            title: "Site Administration",
            url: "/admin/settings",
            icon: Shield,
            group: "Account",
          },
        ]
      : []),
    {
      title: "Getting Started",
      url: CROSS_LINKS.docs,
      icon: Rocket,
      group: "Documentation",
    },
    {
      title: "Create Workspace",
      url: `${CROSS_LINKS.docs}/getting-started/workspace`,
      icon: Users,
      group: "Documentation",
    },
    {
      title: "Create VCS Connection",
      url: `${CROSS_LINKS.docs}/getting-started/vcs-connection`,
      icon: GitBranch,
      group: "Documentation",
    },
    {
      title: "Create AI Connection",
      url: `${CROSS_LINKS.docs}/getting-started/ai-connection`,
      icon: Brain,
      group: "Documentation",
    },
    {
      title: "Create First Project",
      url: `${CROSS_LINKS.docs}/getting-started/first-project`,
      icon: Code,
      group: "Documentation",
    },
    {
      title: "Generate Project Token",
      url: `${CROSS_LINKS.docs}/getting-started/project-token`,
      icon: FileCode,
      group: "Documentation",
    },
    {
      title: "Setup CI/CD Pipeline",
      url: `${CROSS_LINKS.docs}/getting-started/pipeline-setup`,
      icon: SettingsIcon,
      group: "Documentation",
    },
  ];

  const navigation = (
    <nav className="flex min-h-0 flex-1 flex-col gap-7 overflow-y-auto px-3 py-6">
      {["Workspace", "Settings", "Account"].map((group) => {
        const links = searchItems.filter((item) => item.group === group);
        return (
          links.length > 0 && (
            <div key={group} className="space-y-1">
              <h2 className="px-3 pb-1 text-[11px] font-semibold uppercase !tracking-widest text-muted-foreground">
                {group}
              </h2>
              {links.map(({ url, title, icon: Icon }) => (
                <NavLink to={url} key={url} className="ui-nav-link text-[13px]">
                  <Icon className="size-4 shrink-0" />
                  {title}
                </NavLink>
              ))}
            </div>
          )
        );
      })}
      <a href={CROSS_LINKS.docs} className="ui-nav-link mt-auto text-[13px]">
        <BookOpen className="size-4" />
        Documentation
      </a>
    </nav>
  );

  const handleSearchSelect = (url: string) => {
    setSearchOpen(false);
    if (url.startsWith("http")) {
      window.location.href = url;
    } else {
      navigate(url);
    }
  };

  return (
    <div className="min-h-svh flex flex-col w-full bg-background xl:has-[>aside]:pl-56">
      <TopNavigation navigation={navigation} onSearchClick={() => setSearchOpen(true)} />

      {/* Main Content */}
      <main className="min-w-0 flex-1">
        {FEATURES.BILLING && <CloudSubscriptionNotice />}
        <Outlet />
      </main>

      {/* Command Palette */}
      <CommandDialog open={searchOpen} onOpenChange={setSearchOpen}>
        <CommandInput placeholder="Search for pages, settings, and documentation..." />
        <CommandList>
          <CommandEmpty>No results found.</CommandEmpty>
          {Object.entries(
            searchItems.reduce(
              (acc, item) => {
                if (!acc[item.group]) acc[item.group] = [];
                acc[item.group].push(item);
                return acc;
              },
              {} as Record<string, typeof searchItems>,
            ),
          ).map(([group, items]) => (
            <CommandGroup key={group} heading={group}>
              {items.map((item) => {
                const Icon = item.icon;
                return (
                  <CommandItem
                    key={item.url}
                    onSelect={() => handleSearchSelect(item.url)}
                    className="cursor-pointer"
                  >
                    <Icon className="mr-2 h-4 w-4" />
                    <span>{item.title}</span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          ))}
        </CommandList>
      </CommandDialog>
    </div>
  );
}
