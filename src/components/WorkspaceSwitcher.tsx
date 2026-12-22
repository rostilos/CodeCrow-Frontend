import { useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Check, ChevronsUpDown, Plus, Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog } from "@/components/ui/dialog";
import type { WorkspaceDTO } from "@/api_service/workspace/workspaceService";
import { useWorkspace } from "@/context/WorkspaceContext";
import { CreateWorkspaceDialog } from "./CreateWorkspaceDialog";

function WorkspaceMark({ name }: { name?: string }) {
  return (
    <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-md bg-primary/10 text-sm font-bold uppercase text-primary">
      {name?.trim().charAt(0) || <Building2 className="size-4" />}
    </span>
  );
}

export function WorkspaceSwitcher() {
  const [open, setOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const { currentWorkspace, workspaces, setCurrentWorkspace } = useWorkspace();
  const navigate = useNavigate();
  const location = useLocation();

  const handleWorkspaceSelect = (workspace: WorkspaceDTO) => {
    setCurrentWorkspace(workspace);
    setOpen(false);
    const relativePath = location.pathname.match(/^\/dashboard\/[^/]+(.*)$/)?.[1];
    navigate(`/dashboard/${workspace.slug}${relativePath || "/projects"}`);
  };

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            ref={trigger}
            variant="ghost"
            aria-label={`Select workspace${currentWorkspace ? ", " + currentWorkspace.name : ""}`}
            title={currentWorkspace?.name}
            className="min-w-0 max-w-64 justify-start px-1.5 hover:bg-muted data-[state=open]:bg-muted sm:w-56 sm:px-2"
          >
            <WorkspaceMark name={currentWorkspace?.name} />
            <span className="min-w-0 truncate text-left">{currentWorkspace?.name || "Select workspace"}</span>
            <ChevronsUpDown className="ml-auto text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          aria-label="Workspaces"
          align="start"
          sideOffset={8}
          collisionPadding={12}
          onCloseAutoFocus={event => { if (dialogOpen) event.preventDefault(); }}
          className="w-80 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl p-0 shadow-lg"
        >
          <Command label="Switch workspace" loop>
            <CommandInput className="h-11 min-w-0" placeholder="Search workspaces…" />
            <CommandList className="max-h-[min(20rem,45dvh)]">
              <CommandEmpty>No matching workspaces</CommandEmpty>
              <CommandGroup heading="Workspaces">
                {workspaces.map((workspace) => (
                  <CommandItem
                    key={workspace.id}
                    value={workspace.slug}
                    keywords={[workspace.name]}
                    onSelect={() => handleWorkspaceSelect(workspace)}
                    className="cursor-pointer gap-3 rounded-lg py-2"
                  >
                    <WorkspaceMark name={workspace.name} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium" title={workspace.name}>{workspace.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{workspace.slug}</span>
                    </span>
                    {currentWorkspace?.id === workspace.id && (
                      <><Check className="size-4 shrink-0 text-primary" /><span className="sr-only">Current workspace</span></>
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
          <div className="border-t p-1.5">
            <Button
              variant="ghost"
              className="w-full justify-start px-3"
              onClick={() => { setOpen(false); setDialogOpen(true); }}
            >
              <Plus /> Create workspace
            </Button>
          </div>
        </PopoverContent>
      </Popover>
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <CreateWorkspaceDialog
          onCloseAutoFocus={event => {
            event.preventDefault();
            trigger.current?.focus();
          }}
          onCancel={() => setDialogOpen(false)}
          onSuccess={() => setDialogOpen(false)}
        />
      </Dialog>
    </>
  );
}
