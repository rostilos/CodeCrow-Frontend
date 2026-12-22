import { PageHeader } from "@/components/ui/page-header";
import { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { jobApi, Job, JobStatus, JobType, JobFilters } from "@/api_service/job/jobApi";
import { useWorkspace } from "@/context/WorkspaceContext";
import { useWorkspaceRoutes } from "@/hooks/useWorkspaceRoutes";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PageControls } from "@/components/ui/page-controls";
import { JobFilterControls, JobTable } from "@/components/ui/job-table";
import { Skeleton } from "@/components/ui/skeleton";
import { ChevronLeft, RefreshCw } from "lucide-react";

export default function JobsPage() {
  const { namespace } = useParams<{ namespace: string }>();
  const { currentWorkspace } = useWorkspace();
  const navigate = useNavigate();
  const routes = useWorkspaceRoutes();
  const [searchParams, setSearchParams] = useSearchParams();

  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);

  // Derive filter/page state from URL search params
  const statusFilter = (searchParams.get("status") as JobStatus) || "ALL";
  const typeFilter = (searchParams.get("type") as JobType) || "ALL";
  const page = parseInt(searchParams.get("page") || "0", 10);

  const updateSearchParams = useCallback(
    (updates: Record<string, string | null>) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        for (const [key, value] of Object.entries(updates)) {
          if (value === null) next.delete(key);
          else next.set(key, value);
        }
        return next;
      });
    },
    [setSearchParams],
  );

  const fetchJobs = useCallback(async () => {
    if (!currentWorkspace || !namespace) return;

    setLoading(true);
    setError(null);

    try {
      const filters: JobFilters = {
        page,
        size: 20,
        ...(statusFilter !== "ALL" && { status: statusFilter }),
        ...(typeFilter !== "ALL" && { type: typeFilter }),
      };

      const response = await jobApi.listProjectJobs(currentWorkspace.slug, namespace, filters);
      setJobs(response.jobs);
      setTotalPages(response.totalPages);
      setTotalElements(response.totalElements);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load jobs");
    } finally {
      setLoading(false);
    }
  }, [currentWorkspace, namespace, page, statusFilter, typeFilter]);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  // Auto-refresh for running jobs
  useEffect(() => {
    const hasRunningJobs = jobs.some((j) => j.status === "RUNNING" || j.status === "PENDING");
    if (!hasRunningJobs) return;

    const interval = setInterval(fetchJobs, 5000);
    return () => clearInterval(interval);
  }, [jobs, fetchJobs]);

  const getJobUrl = (jobId: string) => {
    return routes.projectJobDetail(namespace!, jobId);
  };

  if (loading && jobs.length === 0) {
    return (
      <div className="app-page">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="app-page">
      <div className="app-toolbar">
        <div className="flex min-w-0 flex-wrap items-center gap-4">
          <Button variant="ghost" size="sm" onClick={() => navigate(routes.projectDetail(namespace!))}>
            <ChevronLeft className="h-4 w-4 mr-1" />
            Back to Project
          </Button>
          <div>
            <PageHeader title="Jobs" description="View and monitor background jobs for this project" />
          </div>
        </div>
        <Button onClick={fetchJobs} variant="outline" size="sm">
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      <JobFilterControls
        status={statusFilter}
        type={typeFilter}
        onStatus={(value) => updateSearchParams({ status: value === "ALL" ? null : value, page: null })}
        onType={(value) => updateSearchParams({ type: value === "ALL" ? null : value, page: null })}
      />

      {error && (
        <Card className="border-destructive">
          <CardContent className="pt-6">
            <p className="text-destructive">{error}</p>
          </CardContent>
        </Card>
      )}

      <JobTable jobs={jobs} getJobUrl={getJobUrl} showTrigger />

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="app-toolbar">
          <p className="text-sm text-muted-foreground">
            Showing {jobs.length} of {totalElements} jobs
          </p>
          <PageControls
            page={page}
            total={totalPages}
            onChange={(next) => updateSearchParams({ page: next <= 0 ? null : String(next) })}
          />
        </div>
      )}
    </div>
  );
}
