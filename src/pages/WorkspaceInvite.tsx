import { useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { workspaceService } from "@/api_service/workspace/workspaceService";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { authUtils } from "@/lib/auth";
import { ROUTES } from "@/lib/routes";

export default function WorkspaceInvite() {
  const { workspaceSlug } = useParams();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState("");
  const inviteStorageKey = `codecrow:workspace-invite:${pathname}`;
  const token = sessionStorage.getItem(inviteStorageKey);
  const account = authUtils.getUser();

  const accept = async () => {
    if (!workspaceSlug || !token || accepting) return;
    setAccepting(true);
    setError("");
    try {
      await workspaceService.acceptInvite(workspaceSlug, token);
      sessionStorage.removeItem(inviteStorageKey);
      navigate(ROUTES.PROJECTS(workspaceSlug), { replace: true });
    } catch (error) {
      setError((error as { message?: string })?.message || "Could not accept the invitation.");
      setAccepting(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Workspace invitation</CardTitle>
          <CardDescription>Join {workspaceSlug} using the CodeCrow account invited by email.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {account?.email && <p className="text-sm text-muted-foreground">Signed in as {account.email}</p>}
          {(error || !token) && (
            <p role="alert" className="text-sm text-destructive">{error || "This invitation link is incomplete."}</p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button disabled={!token || accepting} onClick={() => void accept()}>
              {accepting ? "Accepting…" : "Accept invitation"}
            </Button>
            <Button variant="ghost" asChild><Link to="/workspace">Back to workspaces</Link></Button>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
