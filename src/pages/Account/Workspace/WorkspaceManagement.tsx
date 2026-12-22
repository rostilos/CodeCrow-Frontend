import { SettingsLayout } from "@/components/ui/settings-layout";
import { PageHeader } from "@/components/ui/page-header";
import { useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import WorkspaceMembers from "@/components/WorkspaceManagement";
import WorkspaceConfiguration from "@/components/WorkspaceConfiguration";
import WorkspaceDangerZone from "@/components/WorkspaceDangerZone";
import BillingSettings from "../Billing/BillingSettings";
import { usePermissions } from "@/hooks/usePermissions";
import { useToast } from "@/hooks/use-toast";
import { useWorkspaceRoutes } from "@/hooks/useWorkspaceRoutes";
import { useWorkspace } from "@/context/WorkspaceContext";
import { Users, Settings, AlertTriangle, CreditCard } from "lucide-react";
import { FEATURES } from "@/config/features";

const navItems = [
  { id: "members", label: "Members", icon: Users },
  // Billing tab only shown when feature is enabled
  ...(FEATURES.BILLING ? [{ id: "billing", label: "Billing", icon: CreditCard }] : []),
  { id: "configuration", label: "Configuration", icon: Settings },
  { id: "danger", label: "Danger Zone", icon: AlertTriangle, danger: true },
];

export default function WorkspaceManagementPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { canManageWorkspace, loading, isWorkspaceOwner } = usePermissions();
  const { toast } = useToast();
  const routes = useWorkspaceRoutes();
  const { currentWorkspace } = useWorkspace();

  const activeTab = searchParams.get("tab") || "members";

  const handleNavClick = (tabId: string) => {
    navigate(`?tab=${tabId}`);
  };

  // Redirect if user doesn't have permission
  useEffect(() => {
    if (!loading && !canManageWorkspace()) {
      toast({
        title: "Access Denied",
        description: "You don't have permission to manage workspace settings",
        variant: "destructive",
      });
      navigate(routes.projects());
    }
  }, [loading, canManageWorkspace, navigate]);

  // Don't render if no permission
  if (loading || !canManageWorkspace()) {
    return null;
  }

  const renderContent = () => {
    switch (activeTab) {
      case "members":
        return <WorkspaceMembers />;
      case "billing":
        return <BillingSettings />;
      case "configuration":
        return <WorkspaceConfiguration />;
      case "danger":
        return <WorkspaceDangerZone />;
      default:
        return <WorkspaceMembers />;
    }
  };

  return (
    <div className="app-page">
      <PageHeader
        title={`${currentWorkspace?.name || "Workspace"} Settings`}
        description="Manage workspace members, configuration, and settings"
      />

      <SettingsLayout
        items={navItems.filter(
          (item) => item.id !== "billing" || (FEATURES.BILLING && isWorkspaceOwner()),
        )}
        active={activeTab}
        onSelect={handleNavClick}
      >
        {renderContent()}
      </SettingsLayout>
    </div>
  );
}
