import { useNavigate } from "react-router-dom";
import { LogOut, Shield, TicketPercent, User } from "lucide-react";
import { authUtils } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { useSiteAdmin } from "@/hooks/useSiteAdmin";
import { FEATURES } from "@/config/features";
import { Button } from "./button";
import { Avatar, AvatarImage, AvatarFallback } from "./avatar";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "./dropdown-menu";

export function AccountMenu({ settingsUrl }: { settingsUrl?: string }) {
  const navigate = useNavigate();
  const { isSiteAdmin } = useSiteAdmin();
  const user = authUtils.getUser();
  const { toast } = useToast();
  const handleLogout = () => {
    authUtils.logout();
    navigate("/");
    toast({
      title: "Logged out successfully",
      description: "You have been logged out of CodeCrow.",
    });
  };

  const getUserInitials = (username?: string) => {
    if (!username) return "U";
    return username.substring(0, 2).toUpperCase();
  };

  const getDisplayName = (username?: string) => {
    if (!username) return "User";
    return username.charAt(0).toUpperCase() + username.slice(1);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" aria-label="Account menu" className="h-9 gap-2 px-2">
          <Avatar className="h-7 w-7">
            <AvatarImage src={user?.avatarUrl} alt={user?.username} referrerPolicy="no-referrer" />
            <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
              {getUserInitials(user?.username)}
            </AvatarFallback>
          </Avatar>
          <span className="hidden max-w-32 truncate text-sm font-medium 2xl:block">
            {getDisplayName(user?.username)}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 break-words">
        <div className="px-2 py-1.5">
          <p className="text-sm font-medium">{getDisplayName(user?.username)}</p>
          <p className="text-xs text-muted-foreground">{user?.email}</p>
        </div>
        {settingsUrl && FEATURES.USAGE_ANALYTICS && isSiteAdmin && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => navigate("/admin/cloud/usage")}>
              <Shield className="mr-2 h-4 w-4" />
              Cloud AI spend
            </DropdownMenuItem>
          </>
        )}
        {settingsUrl && FEATURES.BILLING && isSiteAdmin && (
          <DropdownMenuItem onClick={() => navigate("/admin/cloud/discounts")}>
            <TicketPercent className="mr-2 h-4 w-4" />
            Discount codes
          </DropdownMenuItem>
        )}
        {settingsUrl && FEATURES.INSTANCE_ADMIN && isSiteAdmin && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => navigate("/admin/settings")}>
              <Shield className="mr-2 h-4 w-4" />
              Site Administration
            </DropdownMenuItem>
          </>
        )}
        {settingsUrl && (
          <DropdownMenuItem onClick={() => navigate(settingsUrl)}>
            <User className="mr-2 h-4 w-4" />
            User Settings
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={handleLogout} className="text-destructive focus:text-destructive">
          <LogOut className="mr-2 h-4 w-4" />
          Logout
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
