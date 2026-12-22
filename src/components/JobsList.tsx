import { useState, useEffect, useCallback } from "react";
import { jobApi, Job, JobStatus, JobType, JobFilters } from "@/api_service/job/jobApi";
import { useWorkspace } from "@/context/WorkspaceContext";
import { useWorkspaceRoutes } from "@/hooks/useWorkspaceRoutes";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PageControls } from "@/components/ui/page-controls";
import { JobFilterControls, JobTable } from "@/components/ui/job-table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { RefreshCw } from "lucide-react";

interface JobsListProps {
  projectNamespace: string;
  compact?: boolean;
  maxItems?: number;
  refreshKey?: number; // Increment to trigger refresh from parent
  activeTab?: "preview" | "issues" | "activity"; // Current tab to preserve on back navigation
}

export default function JobsList({
  projectNamespace,
  compact = false,
  maxItems,
  refreshKey,
  activeTab,
}: JobsListProps) {
  const { currentWorkspace } = useWorkspace();
  const routes = useWorkspaceRoutes();

  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [statusFilter, setStatusFilter] = useState<JobStatus | "ALL">("ALL");
  const [typeFilter, setTypeFilter] = useState<JobType | "ALL">("ALL");

  const fetchJobs = useCallback(async () => {
    if (!currentWorkspace || !projectNamespace) return;

    setLoading(true);
    setError(null);

    try {
      const filters: JobFilters = {
        page,
        size: maxItems || pageSize,
        ...(statusFilter !== "ALL" && { status: statusFilter }),
        ...(typeFilter !== "ALL" && { type: typeFilter }),
      };

      const response = await jobApi.listProjectJobs(currentWorkspace.slug, projectNamespace, filters);
      // Filter out IGNORED_COMMENT jobs - they are internal and not useful for users
      const filteredJobs = response.jobs.filter((job) => job.jobType !== "IGNORED_COMMENT");
      setJobs(filteredJobs);
      setTotalPages(response.totalPages);
      setTotalElements(response.totalElements);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load jobs");
    } finally {
      setLoading(false);
    }
  }, [currentWorkspace, projectNamespace, page, pageSize, statusFilter, typeFilter, maxItems]);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  // Trigger refresh when parent updates refreshKey
  useEffect(() => {
    if (refreshKey !== undefined && refreshKey > 0) {
      fetchJobs();
    }
  }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-refresh for running jobs
  useEffect(() => {
    const hasRunningJobs = jobs.some((j) => j.status === "RUNNING" || j.status === "PENDING");
    if (!hasRunningJobs) return;

    const interval = setInterval(fetchJobs, 5000);
    return () => clearInterval(interval);
  }, [jobs, fetchJobs]);

  const getJobUrl = (jobId: string) => {
    // Include returnTab so we can restore the correct tab when navigating back
    const params = activeTab ? { returnTab: activeTab } : {};
    return routes.projectJobDetail(projectNamespace, jobId, params);
  };

  if (loading && jobs.length === 0) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (error) {
    return (
      <Card className="border-destructive">
        <CardContent className="pt-6">
          <p className="text-destructive">{error}</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="app-toolbar">
        <JobFilterControls
          status={statusFilter}
          type={typeFilter}
          onStatus={(value) => {
            setStatusFilter(value as JobStatus | "ALL");
            setPage(0);
          }}
          onType={(value) => {
            setTypeFilter(value as JobType | "ALL");
            setPage(0);
          }}
        />
        <Button onClick={fetchJobs} variant="outline" size="sm" className="h-8">
          <RefreshCw className={`h-3 w-3 mr-1 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      <JobTable jobs={jobs} getJobUrl={getJobUrl} compact={compact} />

      {/* Pagination */}
      {!maxItems && (
        <div className="app-toolbar">
          <div className="flex items-center gap-4">
            <p className="text-xs text-muted-foreground">
              Showing {jobs.length} of {totalElements} jobs
            </p>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Per page:</span>
              <Select
                value={pageSize.toString()}
                onValueChange={(v) => {
                  setPageSize(Number(v));
                  setPage(0);
                }}
              >
                <SelectTrigger aria-label="Jobs per page" className="w-16 h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="20">20</SelectItem>
                  <SelectItem value="50">50</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          {totalPages > 1 && <PageControls page={page} total={totalPages} onChange={setPage} />}
        </div>
      )}
    </div>
  );
}
