import { severities } from "@/components/ui/severity";
import { PageHeader } from "@/components/ui/page-header";
import { useState, useEffect } from "react";
import {
  useParams,
  useNavigate,
  useSearchParams,
  Link,
} from "react-router-dom";
import {
  ArrowLeft,
  CheckSquare,
  Square,
  Code2,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/context/WorkspaceContext";
import {
  analysisService,
  type AnalysisIssue,
} from "@/api_service/analysis/analysisService";
import { useToast } from "@/hooks/use-toast";
import IssuesByFileDisplay from "@/components/IssuesByFileDisplay";
import IssueFilterPanel, {
  type IssueFilters,
} from "@/components/IssueFilterPanel";
import { useWorkspaceRoutes } from "@/hooks/useWorkspaceRoutes";

export default function BranchIssues() {
  const { namespace, branchName } = useParams<{
    namespace: string;
    branchName: string;
  }>();
  const navigate = useNavigate();
  const routes = useWorkspaceRoutes();
  const [searchParams, setSearchParams] = useSearchParams();
  const { currentWorkspace } = useWorkspace();
  const { toast } = useToast();
  const [issues, setIssues] = useState<AnalysisIssue[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selectedIssues, setSelectedIssues] = useState<Set<string>>(new Set());
  const [bulkUpdating, setBulkUpdating] = useState(false);
  const [reconciling, setReconciling] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalIssues, setTotalIssues] = useState(0);
  const [pageSize] = useState(50);
  const [filters, setFilters] = useState<IssueFilters>({
    severity: "ALL",
    status: "open",
    category: "ALL",
    filePath: "",
    author: "",
    dateFrom: undefined,
    dateTo: undefined,
  });

  useEffect(() => {
    // Read filters from URL first
    const newFilters: IssueFilters = {
      severity: "ALL",
      status: "open", // Default to showing only open issues
      category: "ALL",
      filePath: "",
      author: "",
      dateFrom: undefined,
      dateTo: undefined,
    };

    const severityParam = searchParams.get("severity");
    if (
      severityParam &&
      severities.some(key => key === severityParam.toUpperCase())
    ) {
      newFilters.severity = severityParam.toUpperCase();
    }

    const statusParam = searchParams.get("status");
    if (
      statusParam &&
      ["open", "resolved", "ALL"].includes(statusParam.toLowerCase())
    ) {
      newFilters.status = statusParam.toLowerCase();
    }

    const categoryParam = searchParams.get("category");
    if (categoryParam) {
      newFilters.category = categoryParam.toUpperCase();
    }

    const filePathParam = searchParams.get("filePath");
    if (filePathParam) {
      newFilters.filePath = filePathParam;
    }

    const authorParam = searchParams.get("author");
    if (authorParam) {
      newFilters.author = authorParam;
    }

    const dateFromParam = searchParams.get("dateFrom");
    if (dateFromParam) {
      newFilters.dateFrom = new Date(dateFromParam);
    }

    const dateToParam = searchParams.get("dateTo");
    if (dateToParam) {
      newFilters.dateTo = new Date(dateToParam);
    }

    setFilters(newFilters);
    // Load data with the parsed filters
    loadBranchData(newFilters, 1, false);
  }, [namespace, branchName, currentWorkspace]);

  const loadBranchData = async (
    filterOverrides?: Partial<IssueFilters>,
    page: number = 1,
    append: boolean = false,
  ) => {
    if (!namespace || !branchName || !currentWorkspace) return;

    // Use passed filters or current state
    const activeFilters = { ...filters, ...filterOverrides };

    if (append) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }

    try {
      // Map frontend status to API status parameter
      const apiStatus =
        activeFilters.status === "ALL" ? "all" : activeFilters.status;
      const response = await analysisService.getBranchIssues(
        currentWorkspace.slug,
        namespace,
        decodeURIComponent(branchName),
        apiStatus,
        page,
        pageSize,
        true, // excludeDiff
        {
          severity: activeFilters.severity,
          category: activeFilters.category,
          filePath: activeFilters.filePath,
          author: activeFilters.author,
        },
      );

      if (append) {
        setIssues((prev) => [...prev, ...response.issues]);
      } else {
        setIssues(response.issues);
      }
      setTotalIssues(response.total);
      setCurrentPage(page);
    } catch (error: any) {
      // If 404, the project/branch doesn't exist in this workspace - navigate away
      if (error.response?.status === 404 || error.status === 404) {
        toast({
          title: "Not found",
          description: "This project or branch doesn't exist in this workspace",
          variant: "destructive",
        });
        navigate(routes.projects());
        return;
      }
      toast({
        title: "Failed to load branch issues",
        description: error.message || "Could not load branch data",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  const loadMoreIssues = async () => {
    if (issues.length < totalIssues) {
      await loadBranchData(undefined, currentPage + 1, true);
    }
  };

  const handleFiltersChange = (newFilters: IssueFilters) => {
    setFilters(newFilters);
    // Reset pagination and reload data when any filter changes
    setCurrentPage(1);
    loadBranchData(newFilters, 1, false);

    const newParams = new URLSearchParams();

    if (newFilters.severity !== "ALL") {
      newParams.set("severity", newFilters.severity);
    }
    // Only add status to URL if it's not the default 'open'
    if (newFilters.status !== "open") {
      newParams.set("status", newFilters.status);
    }
    if (newFilters.category !== "ALL") {
      newParams.set("category", newFilters.category);
    }
    if (newFilters.filePath) {
      newParams.set("filePath", newFilters.filePath);
    }
    if (newFilters.author) {
      newParams.set("author", newFilters.author);
    }
    if (newFilters.dateFrom) {
      newParams.set("dateFrom", newFilters.dateFrom.toISOString());
    }
    if (newFilters.dateTo) {
      newParams.set("dateTo", newFilters.dateTo.toISOString());
    }

    setSearchParams(newParams);
  };

  const handleUpdateIssueStatus = async (
    issueId: string,
    newStatus: "open" | "resolved",
  ) => {
    if (!currentWorkspace || !namespace) return;

    try {
      const isResolved = newStatus === "resolved";
      // Find the issue to get its commit hash for context
      const issueToUpdate = issues.find((i) => i.id === issueId);
      const commitHash = issueToUpdate?.commitHash || undefined;

      // IMPORTANT: use the branch-specific endpoint so only the BranchIssue
      // is mutated — the origin CodeAnalysisIssue must stay immutable.
      const response = await analysisService.updateBranchIssueStatus(
        currentWorkspace.slug,
        namespace,
        issueId,
        isResolved,
        undefined, // comment
        undefined, // no PR context in branch view
        isResolved ? commitHash : undefined,
      );

      if (!response.success) {
        throw new Error(
          response.errorMessage || "Failed to update issue status",
        );
      }

      setIssues((prev) =>
        prev.map((issue) =>
          issue.id === issueId ? { ...issue, status: newStatus } : issue,
        ),
      );
      toast({
        title: "Success",
        description: "Issue status updated successfully",
      });
    } catch (error: any) {
      toast({
        title: "Failed to update issue status",
        description: error.message || "Could not update issue status",
        variant: "destructive",
      });
    }
  };

  const handleSelectionChange = (issueId: string, selected: boolean) => {
    setSelectedIssues((prev) => {
      const next = new Set(prev);
      if (selected) {
        next.add(issueId);
      } else {
        next.delete(issueId);
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    if (selectedIssues.size === filteredIssues.length) {
      setSelectedIssues(new Set());
    } else {
      setSelectedIssues(new Set(filteredIssues.map((i) => i.id)));
    }
  };

  const handleBulkStatusUpdate = async (newStatus: "open" | "resolved") => {
    if (!currentWorkspace || !namespace || selectedIssues.size === 0) return;

    setBulkUpdating(true);
    try {
      const isResolved = newStatus === "resolved";
      // IMPORTANT: use the branch-specific bulk endpoint so only BranchIssues
      // are mutated — origin CodeAnalysisIssue records must stay immutable.
      const result = await analysisService.bulkUpdateBranchIssueStatus(
        currentWorkspace.slug,
        namespace,
        Array.from(selectedIssues),
        isResolved,
      );

      // Update local state for successful updates
      setIssues((prev) =>
        prev.map((issue) =>
          selectedIssues.has(issue.id) &&
          !result.failedIds.includes(Number(issue.id))
            ? { ...issue, status: newStatus }
            : issue,
        ),
      );

      toast({
        title: "Bulk update complete",
        description: `${result.successCount} issue(s) updated${result.failureCount > 0 ? `, ${result.failureCount} failed` : ""}`,
        variant: result.failureCount > 0 ? "destructive" : "default",
      });

      // Clear selection
      setSelectedIssues(new Set());
    } catch (error: any) {
      toast({
        title: "Failed to update issues",
        description: error.message || "Could not update issue statuses",
        variant: "destructive",
      });
    } finally {
      setBulkUpdating(false);
    }
  };

  const handleFullReconcile = async () => {
    if (!currentWorkspace || !namespace || !branchName) return;

    setReconciling(true);
    try {
      const queued = await analysisService.triggerFullReconcile(
        currentWorkspace.slug,
        namespace,
        decodeURIComponent(branchName),
      );

      toast({
        title: "Reconciliation task queued",
        description:
          queued.message || "The pipeline agent will process it shortly.",
      });

      // Poll for completion
      const taskId = queued.taskId;
      const pollInterval = setInterval(async () => {
        try {
          const status = await analysisService.getReconcileTaskStatus(
            currentWorkspace.slug,
            namespace,
            taskId,
          );

          if (status.status === "COMPLETED") {
            clearInterval(pollInterval);
            setReconciling(false);
            toast({
              title: "Full reconciliation complete",
              description:
                status.message ||
                `${status.totalIssues ?? 0} open issues remaining, ${status.resolvedIssues ?? 0} newly resolved across ${status.filesChecked ?? 0} files`,
            });
            loadBranchData(filters, 1, false);
          } else if (status.status === "FAILED") {
            clearInterval(pollInterval);
            setReconciling(false);
            toast({
              title: "Reconciliation failed",
              description: status.error || "The reconciliation task failed",
              variant: "destructive",
            });
          }
          // PENDING or IN_PROGRESS → keep polling
        } catch {
          clearInterval(pollInterval);
          setReconciling(false);
        }
      }, 5000); // poll every 5 seconds
    } catch (error: any) {
      setReconciling(false);
      toast({
        title: "Reconciliation failed",
        description: error.message || "Could not queue full reconciliation",
        variant: "destructive",
      });
    }
  };

  // Server returns pre-filtered results for status/severity/category/filePath
  // We only apply date filters client-side (not yet supported on backend)
  const filteredIssues = issues.filter((issue) => {
    // Date range filter (client-side only)
    const issueDate = issue.createdAt ? new Date(issue.createdAt) : null;
    const matchesDateFrom =
      !filters.dateFrom || !issueDate || issueDate >= filters.dateFrom;
    const matchesDateTo =
      !filters.dateTo || !issueDate || issueDate <= filters.dateTo;

    return matchesDateFrom && matchesDateTo;
  });

  const handleGoBack = (e: React.MouseEvent) => {
    // Allow ctrl+click and middle-click to open in new tab
    if (e.ctrlKey || e.metaKey || e.button === 1) return;
    e.preventDefault();
    navigate(-1);
  };

  // Fallback URL for ctrl+click / new tab — includes branch + issues tab
  const backUrl = (() => {
    const params = new URLSearchParams();
    if (branchName) {
      params.set("branch", decodeURIComponent(branchName));
    }
    params.set("subTab", "issues");
    return `${routes.projectDetail(namespace!)}?${params.toString()}`;
  })();

  if (loading) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-muted rounded w-1/4"></div>
          <div className="h-32 bg-muted rounded"></div>
          <div className="h-64 bg-muted rounded"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-page">
      <Button variant="ghost" size="sm" className="mb-6" asChild>
        <Link to={backUrl} onClick={handleGoBack}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Project Dashboard
        </Link>
      </Button>

      <div className="app-toolbar">
        <PageHeader title={<>Branch Issues: {decodeURIComponent(branchName || "")}</>} />
        <div className="flex items-center gap-2">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" size="sm" disabled={reconciling}>
                <RefreshCw
                  className={`h-4 w-4 mr-1.5 ${reconciling ? "animate-spin" : ""}`}
                />
                {reconciling ? "Reconciling..." : "Full Reconcile"}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Full Branch Reconciliation</AlertDialogTitle>
                <AlertDialogDescription className="space-y-2">
                  <span className="block">
                    This will check <strong>every unresolved issue</strong> in
                    this branch against the current source code. Issues whose
                    code has been removed or changed will be automatically
                    resolved.
                  </span>
                  <span className="block text-yellow-600 dark:text-yellow-400 font-medium">
                    ⚠️ Warning: Issues without deterministic anchors will be
                    sent to AI for analysis, which may consume a significant
                    amount of LLM tokens. The cost depends on the number of
                    ambiguous issues.
                  </span>
                  <span className="block">
                    This operation may take a few minutes for branches with many
                    issues.
                  </span>
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleFullReconcile}>
                  Run Full Reconcile
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          {namespace && branchName && (
            <Button variant="outline" size="sm" asChild>
              <Link
                to={routes.branchSourceView(
                  namespace,
                  decodeURIComponent(branchName),
                )}
                className="flex items-center gap-1.5"
              >
                <Code2 className="h-4 w-4" />
                View Source
                <ExternalLink className="h-3 w-3" />
              </Link>
            </Button>
          )}
        </div>
      </div>

      <div className="flex gap-6">
        {/* Filter Sidebar - Left */}
        <div className="w-64 shrink-0 hidden lg:block self-start">
          <IssueFilterPanel
            filters={filters}
            onFiltersChange={handleFiltersChange}
            issueCount={totalIssues}
          />
        </div>

        {/* Main content */}
        <div className="flex-1 min-w-0">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-4 pb-4">
              <div className="flex flex-col gap-1">
                <CardTitle>Issues</CardTitle>
                <CardDescription>
                  {totalIssues} total issue{totalIssues !== 1 ? "s" : ""} found
                  {filteredIssues.length !== issues.length &&
                    ` (${filteredIssues.length} shown after filters)`}
                </CardDescription>
              </div>
            </CardHeader>

            {/* Bulk Action Bar - shows when at least 1 issue is selected */}
            {selectedIssues.size > 0 && (
              <div className="app-toolbar border-b bg-muted/50 px-4 py-3">
                <div className="flex items-center gap-4">
                  <Button variant="ghost" size="sm" onClick={handleSelectAll}>
                    {selectedIssues.size === filteredIssues.length ? (
                      <>
                        <Square className="mr-2 h-4 w-4" />
                        Deselect All
                      </>
                    ) : (
                      <>
                        <CheckSquare className="mr-2 h-4 w-4" />
                        Select All ({filteredIssues.length})
                      </>
                    )}
                  </Button>
                  <span className="text-sm text-muted-foreground">
                    {selectedIssues.size} issue
                    {selectedIssues.size !== 1 ? "s" : ""} selected
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={bulkUpdating}
                    onClick={() => handleBulkStatusUpdate("resolved")}
                  >
                    Mark as Resolved
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={bulkUpdating}
                    onClick={() => handleBulkStatusUpdate("open")}
                  >
                    Mark as Open
                  </Button>
                </div>
              </div>
            )}

            <CardContent className={selectedIssues.size > 0 ? "pt-4" : ""}>
              {filteredIssues.length > 0 ? (
                <>
                  <IssuesByFileDisplay
                    issues={filteredIssues}
                    projectNamespace={namespace || ""}
                    branchName={
                      branchName ? decodeURIComponent(branchName) : undefined
                    }
                    onUpdateIssueStatus={handleUpdateIssueStatus}
                    selectionEnabled={true}
                    selectedIssues={selectedIssues}
                    onSelectionChange={handleSelectionChange}
                    filters={{
                      severity: filters.severity,
                      status: filters.status,
                      category: filters.category,
                    }}
                  />
                  {/* Load More Button */}
                  {issues.length < totalIssues && (
                    <div className="flex justify-center mt-6">
                      <Button
                        variant="outline"
                        onClick={loadMoreIssues}
                        disabled={loadingMore}
                      >
                        {loadingMore
                          ? "Loading..."
                          : `Load More (${issues.length} of ${totalIssues})`}
                      </Button>
                    </div>
                  )}
                </>
              ) : (
                <div className="text-center py-12">
                  <p className="text-muted-foreground">
                    {issues.length === 0
                      ? "No issues found for this branch"
                      : "No issues match the current filters"}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
