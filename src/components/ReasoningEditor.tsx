import { useId, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { aiConnectionService, type ReasoningOverrides, type ReasoningScope, type ReasoningSettings } from "@/api_service/ai/aiConnectionService";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";

const tasks = {
  planning: "Change scan and planning",
  exploration: "File review and tools",
  synthesis: "File review synthesis",
  verification: "Finding verification",
  cross_file: "Cross-file review",
  reconciliation: "Deduplication",
  aggregation: "Report generation",
  final_verification: "Final verification",
  branch: "Branch analysis",
  repair: "Output repair",
  command: "Ask and summarize",
  qa: "QA documentation",
};

const label = (level?: string) =>
  level === "xhigh" ? "Extra high" : level ? level[0].toUpperCase() + level.slice(1) : "Provider default";

export function ReasoningEditor({ workspace, scope, title }: {
  workspace: string;
  scope?: ReasoningScope;
  title?: string;
}) {
  const { toast } = useToast();
  const editorId = useId();
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState<ReasoningSettings>();
  const [values, setValues] = useState<ReasoningOverrides>({});
  const [busy, setBusy] = useState(false);
  const name = !scope ? "Workspace" : "projectId" in scope ? "Project" : "Connection";

  async function request(save: boolean) {
    setBusy(true);
    try {
      const response = await aiConnectionService.reasoningSettings(workspace, scope, save ? values : undefined);
      setSettings(response);
      setValues(response.overrides);
      if (save) {
        setOpen(false);
        toast({ title: "Reasoning settings saved", description: "New requests will use these settings." });
      }
    } catch (error) {
      if (!save) setOpen(false);
      toast({ title: "Reasoning settings unavailable", variant: "destructive",
        description: error instanceof Error ? error.message : "Try again later." });
    } finally {
      setBusy(false);
    }
  }

  function select(task: string, text: string) {
    if (!settings) return null;
    const { levels, defaults } = settings.profile;
    const inherited = values.all === "auto" ? defaults[task] : values.all || settings.inherited[task];
    const fallback = task === "all" ? (scope ? "Inherit" : "Automatic by task") :
      `Use default (${label(inherited)})`;
    const id = `${editorId}-${task}`;
    const showAutomatic = !!scope || task !== "all";
    const value = !showAutomatic && values[task] === "auto" ? undefined : values[task];
    return (
      <div key={task} className="grid gap-1.5 py-2 sm:grid-cols-[1fr_58%] sm:items-center sm:gap-3">
        <Label htmlFor={id} className="leading-snug">{text}</Label>
        <Select value={value || "__default__"}
          disabled={busy} onValueChange={level => {
            const next = { ...values };
            if (level === "__default__") delete next[task];
            else next[task] = level;
            setValues(next);
          }}>
          <SelectTrigger id={id}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__default__">{fallback}</SelectItem>
            {showAutomatic && <SelectItem value="auto">
              {task === "all" ? "Automatic by task" : `Automatic (${label(defaults[task])})`}
            </SelectItem>}
            {value && value !== "auto" && !levels.includes(value) &&
              <SelectItem value={value}>{label(value)} (unavailable)</SelectItem>}
            {levels.map(level => <SelectItem key={level} value={level}>{label(level)}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
    );
  }

  return (
    <Dialog open={open} onOpenChange={next => {
      if (busy) return;
      setOpen(next);
      if (next) {
        setSettings(undefined);
        void request(false);
      }
    }}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline"><SlidersHorizontal />{name} reasoning</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{name} reasoning</DialogTitle>
          <DialogDescription className="break-words">
            {title && <strong className="block">{title}</strong>}
            Task settings override the level for all tasks. Projects inherit from their connection, then the workspace.
          </DialogDescription>
        </DialogHeader>
        {settings ? <>
          <p className="text-sm text-muted-foreground">
            {settings.profile.source === "manual" ? "Custom endpoint. No automatic sync. Choose only levels the endpoint accepts."
              : settings.profile.source === "provider" ? "This model has no known effort controls. The provider decides."
              : settings.profile.source === "model" ? "The selected model determines which levels are available. Unsupported choices use the nearest supported level."
              : `Automatic settings use the ${settings.profile.source === "catalog" ? "synced model catalog" : "model family"}.`}
          </p>
          {!!settings.profile.levels.length && <div>
            <div className="border-b pb-2 font-medium">{select("all", "All tasks")}</div>
            <div className="divide-y">{Object.entries(tasks).map(([key, text]) => select(key, text))}</div>
          </div>}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => setValues({})}>
              {scope ? "Reset to inherited" : "Reset to automatic"}
            </Button>
            <Button type="button" disabled={busy} onClick={() => void request(true)}>Save settings</Button>
          </DialogFooter>
        </> : <p role="status">Loading reasoning settings…</p>}
      </DialogContent>
    </Dialog>
  );
}
