import { useQuery } from "@tanstack/react-query";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
const label = (value: string) => value.toLowerCase().replace(/_/g, " ").replace(/^(pr|qa)\b|^./, (prefix) => prefix.toUpperCase());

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
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Monitoring</h1>
          <p className="text-sm text-muted-foreground">Jobs across all projects in this workspace.</p>
        </div>
        <Button
          variant="outline"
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
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {metrics.map((metric) => (
              <Card key={metric.title}>
                <CardHeader className="p-4 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">{metric.title}</CardTitle>
                </CardHeader>
                <CardContent className="p-4 pt-0 text-2xl font-semibold tabular-nums">
                  {metric.count.toLocaleString()}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3" aria-labelledby="recent-jobs-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="recent-jobs-heading" className="text-lg font-semibold">Recent jobs</h2>
          <div className="flex flex-wrap gap-3">
            <label className="grid gap-1 text-sm">
              Status
              <select
                className="h-9 rounded-md border bg-background px-2"
                value={status}
                onChange={(event) => updateFilters(event.target.value, type)}
              >
                <option value="">All statuses</option>
                {statuses.map((value) => <option key={value} value={value}>{label(value)}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm">
              Job type
              <select
                className="h-9 rounded-md border bg-background px-2"
                value={type}
                onChange={(event) => updateFilters(status, event.target.value)}
              >
                <option value="">All job types</option>
                {types.map((value) => <option key={value} value={value}>{label(value)}</option>)}
              </select>
            </label>
          </div>
        </div>

        {jobs.isPending && <p role="status" className="text-sm text-muted-foreground">Loading jobs…</p>}
        {jobs.isError && <p role="alert" className="text-sm text-destructive">Could not load jobs. Try refreshing.</p>}
        {result && (
          <>
            <div className="rounded-lg border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Job</TableHead>
                    <TableHead>Project</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead className="text-right">Logs</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {result.jobs.length === 0 && (
                    <TableRow><TableCell colSpan={5}>No jobs match these filters.</TableCell></TableRow>
                  )}
                  {result.jobs.map((job) => (
                    <TableRow key={job.id}>
                      <TableCell className="min-w-56">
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
                      <TableCell>{job.projectName}</TableCell>
                      <TableCell>
                        <Badge variant={job.status === "FAILED" ? "destructive" : "secondary"}>
                          {label(job.status)}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <time dateTime={job.createdAt}>{new Date(job.createdAt).toLocaleString()}</time>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{job.logCount ?? 0}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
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
            </div>
          </>
        )}
      </section>
    </div>
  );
}
