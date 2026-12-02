import { useQuery } from "@tanstack/react-query";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import { JobStatusBadge } from "@/components/JobStatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import type { JobStatus, JobType } from "@/api_service/job/jobApi";
import { ROUTES } from "@/lib/routes";
import { monitoringApi, useMonitoringAccess } from "./monitoringApi";

const statuses: JobStatus[] = [
  "PENDING", "QUEUED", "WAITING", "RUNNING", "FAILED", "COMPLETED", "CANCELLED", "SKIPPED",
];
const types: JobType[] = [
  "PR_ANALYSIS", "BRANCH_ANALYSIS", "BRANCH_RECONCILIATION", "REPOSITORY_INDEX_BUILD",
  "MANUAL_ANALYSIS", "REPO_SYNC", "SUMMARIZE_COMMAND", "ASK_COMMAND", "ANALYZE_COMMAND",
  "REVIEW_COMMAND", "QA_DOC_COMMAND", "IGNORED_COMMENT",
];
const label = (value: string) => value === "QA_DOC_COMMAND"
  ? "QA Auto-Doc Command"
  : value.toLowerCase().replace(/_/g, " ").replace(/^pr\b|^./, (prefix) => prefix.toUpperCase());

export default function MonitoringPage() {
  const { workspaceSlug = "" } = useParams();
  const access = useMonitoringAccess(workspaceSlug);
  if (access.isPending) return <p className="p-6" role="status">Checking workspace access…</p>;
  if (access.isError) {
    return (
      <div className="space-y-3 p-6">
        <p role="alert">Could not verify access to workspace monitoring.</p>
        <Button variant="outline" onClick={() => void access.refetch()}>Retry</Button>
      </div>
    );
  }
  if (!access.data) return <p className="p-6">Monitoring is available to workspace owners, admins, and members.</p>;
  return <WorkspaceJobs key={workspaceSlug} workspaceSlug={workspaceSlug} />;
}

function WorkspaceJobs({ workspaceSlug }: { workspaceSlug: string }) {
  const [params, setParams] = useSearchParams();
  const status = statuses.find((value) => value === params.get("status")) ?? "";
  const type = types.find((value) => value === params.get("type")) ?? "";
  const requestedPage = Number(params.get("page"));
  const page = Number.isInteger(requestedPage) && requestedPage > 0 && requestedPage <= 2147483647
    ? requestedPage
    : 0;

  function updateFilters(nextStatus: string, nextType: string, nextPage = 0) {
    const next = new URLSearchParams();
    if (nextStatus) next.set("status", nextStatus);
    if (nextType) next.set("type", nextType);
    if (nextPage) next.set("page", String(nextPage));
    setParams(next, { replace: true });
  }
  const queryKey = ["workspace-monitoring", workspaceSlug];
  const stats = useQuery({
    queryKey: [...queryKey, "stats"],
    queryFn: ({ signal }) => monitoringApi.stats(workspaceSlug, signal),
    retry: false,
    gcTime: 0,
  });
  const jobs = useQuery({
    queryKey: [...queryKey, "jobs", page, status, type],
    queryFn: ({ signal }) => monitoringApi.list(workspaceSlug, page, status, type, signal),
    retry: false,
    gcTime: 0,
  });

  const totals = stats.data;
  const metrics = totals && [
    { title: "Completed", count: totals.COMPLETED ?? 0 },
    { title: "Failed", count: totals.FAILED ?? 0 },
    { title: "Running", count: totals.RUNNING ?? 0 },
    { title: "Queued", count: totals.QUEUED ?? 0 },
  ];
  const result = jobs.isError ? undefined : jobs.data;

  return (
    <div className="container mx-auto space-y-6 px-4 py-6 sm:px-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Monitoring</h1>
          <p className="text-sm text-muted-foreground">Jobs across all projects in this workspace.</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={jobs.isFetching || stats.isFetching}
          onClick={() => { void stats.refetch(); void jobs.refetch(); }}
        >
          <RefreshCw className="mr-2 h-4 w-4" /> Refresh
        </Button>
      </div>

      <section className="space-y-3" aria-labelledby="job-summary-heading">
        <h2 id="job-summary-heading" className="text-lg font-semibold">Jobs created in the past 7 days</h2>
        {stats.isError && <p role="alert" className="text-sm text-destructive">Could not load job counts.</p>}
        {stats.isPending && <p role="status" className="text-sm text-muted-foreground">Loading job counts…</p>}
        {!stats.isError && metrics && (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {metrics.map((metric) => (
              <Card key={metric.title}>
                <CardContent className="space-y-2 p-4 sm:p-6">
                  <p className="text-sm font-medium text-muted-foreground">{metric.title}</p>
                  <p className="text-2xl font-semibold tabular-nums">{metric.count.toLocaleString()}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="recent-jobs-heading">
        <Card>
          <CardHeader className="gap-4 space-y-0 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <h2 id="recent-jobs-heading" className="text-lg font-semibold">Recent jobs</h2>
            <div className="grid grid-cols-2 gap-3 sm:flex">
              <Select value={status || "ALL"} onValueChange={(value) => updateFilters(value === "ALL" ? "" : value, type)}>
                <SelectTrigger aria-label="Job status" className="sm:w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All statuses</SelectItem>
                  {statuses.map((value) => <SelectItem key={value} value={value}>{label(value)}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={type || "ALL"} onValueChange={(value) => updateFilters(status, value === "ALL" ? "" : value)}>
                <SelectTrigger aria-label="Job type" className="sm:w-52">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All job types</SelectItem>
                  {types.map((value) => <SelectItem key={value} value={value}>{label(value)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </CardHeader>

          {jobs.isPending && <CardContent role="status" className="p-4 text-sm text-muted-foreground sm:p-6">Loading jobs…</CardContent>}
          {jobs.isError && <CardContent role="alert" className="p-4 text-sm text-destructive sm:p-6">Could not load jobs. Try refreshing.</CardContent>}
          {result && (
            <>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-4 sm:pl-6">Job</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Project</TableHead>
                      <TableHead>Created</TableHead>
                      <TableHead className="pr-4 text-right sm:pr-6">Logs</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {result.jobs.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                          No jobs match these filters.
                        </TableCell>
                      </TableRow>
                    )}
                    {result.jobs.map((job) => (
                      <TableRow key={job.id}>
                        <TableCell className="min-w-40 pl-4 sm:min-w-56 sm:pl-6">
                          <Link
                            className="font-medium text-primary hover:underline"
                            to={ROUTES.PROJECT_JOB_DETAIL(workspaceSlug, job.projectNamespace, job.id)}
                          >
                            {job.title || label(job.jobType)}
                          </Link>
                          <p className="text-xs text-muted-foreground">
                            {label(job.jobType)}{job.prNumber ? ` · PR #${job.prNumber}` : ""}
                            {job.branchName ? ` · ${job.branchName}` : ""}
                          </p>
                        </TableCell>
                        <TableCell>
                          <JobStatusBadge status={job.status} />
                        </TableCell>
                        <TableCell>{job.projectName}</TableCell>
                        <TableCell className="whitespace-nowrap">
                          <time dateTime={job.createdAt}>{new Date(job.createdAt).toLocaleString()}</time>
                        </TableCell>
                        <TableCell className="pr-4 text-right tabular-nums sm:pr-6">{job.logCount ?? 0}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
              <CardFooter className="flex-wrap justify-between gap-3 border-t p-4 sm:p-6">
                <p className="text-sm text-muted-foreground">{result.totalElements.toLocaleString()} jobs</p>
                {(page > 0 || result.totalPages > 1) && (
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" disabled={page === 0} onClick={() => updateFilters(status, type, page - 1)}>
                      Previous
                    </Button>
                    <Button variant="outline" size="sm" disabled={page + 1 >= result.totalPages} onClick={() => updateFilters(status, type, page + 1)}>
                      Next
                    </Button>
                  </div>
                )}
              </CardFooter>
            </>
          )}
        </Card>
      </section>
    </div>
  );
}
