import { Link, useNavigate } from "react-router-dom";
import { format, formatDistanceToNow } from "date-fns";
import type { Job, JobType } from "@/api_service/job/jobApi";
import { JobStatusBadge } from "./job-status-badge";
import { Badge } from "./badge";
import { Progress } from "./progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./table";

const labels: Record<JobType, string> = {
  PR_ANALYSIS: "PR Analysis",
  BRANCH_ANALYSIS: "Branch Analysis",
  BRANCH_RECONCILIATION: "Branch Reconciliation",
  REPOSITORY_INDEX_BUILD: "Repository Index Build",
  MANUAL_ANALYSIS: "Manual Analysis",
  REPO_SYNC: "Repo Sync",
  SUMMARIZE_COMMAND: "Summarize",
  ASK_COMMAND: "Ask",
  ANALYZE_COMMAND: "Analyze",
  REVIEW_COMMAND: "Review",
  QA_DOC_COMMAND: "QA documentation",
  IGNORED_COMMENT: "Ignored Comment",
};

const filterTypes: JobType[] = [
  "PR_ANALYSIS",
  "BRANCH_ANALYSIS",
  "REPOSITORY_INDEX_BUILD",
  "SUMMARIZE_COMMAND",
  "ASK_COMMAND",
  "ANALYZE_COMMAND",
  "REVIEW_COMMAND",
];

export function JobFilterControls({
  status,
  type,
  onStatus,
  onType,
}: {
  status: string;
  type: string;
  onStatus: (status: string) => void;
  onType: (type: string) => void;
}) {
  return (
    <div className="grid w-full grid-cols-2 gap-2 sm:w-auto sm:grid-cols-[10rem_13rem]">
      <Select value={status} onValueChange={onStatus}>
        <SelectTrigger aria-label="Job status">
          <SelectValue placeholder="Status" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="ALL">All statuses</SelectItem>
          {["Running", "Completed", "Failed", "Pending", "Cancelled", "Skipped"].map((name) => (
            <SelectItem key={name} value={name.toUpperCase()}>
              {name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={type} onValueChange={onType}>
        <SelectTrigger aria-label="Job type">
          <SelectValue placeholder="Type" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="ALL">All types</SelectItem>
          {filterTypes.map((key) => (
            <SelectItem key={key} value={key}>
              {labels[key]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function JobDuration({ ms }: { ms?: number }) {
  if (!ms) return "–";
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60000)}m ${((ms % 60000) / 1000).toFixed(0)}s`;
}

interface JobTableProps {
  jobs: Job[];
  getJobUrl: (id: string) => string;
  compact?: boolean;
  showTrigger?: boolean;
}

export function JobTable({ jobs, getJobUrl, compact, showTrigger }: JobTableProps) {
  const navigate = useNavigate();
  return (
    <div className="ui-panel overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Job</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Type</TableHead>
            {showTrigger && <TableHead>Trigger</TableHead>}
            {!compact && <TableHead>Progress</TableHead>}
            <TableHead>Duration</TableHead>
            <TableHead>Created</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {jobs.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={5 + Number(!compact) + Number(!!showTrigger)}
                className="py-8 text-center text-muted-foreground"
              >
                No jobs found
              </TableCell>
            </TableRow>
          )}
          {jobs.map((job) => (
            <TableRow
              key={job.id}
              className="cursor-pointer"
              onClick={(event) => {
                if (event.ctrlKey || event.metaKey) window.open(getJobUrl(job.id), "_blank", "noopener");
                else navigate(getJobUrl(job.id));
              }}
              onAuxClick={(event) => {
                if (event.button === 1) window.open(getJobUrl(job.id), "_blank", "noopener");
              }}
            >
              <TableCell className="min-w-44">
                <Link
                  to={getJobUrl(job.id)}
                  className="block font-medium hover:text-primary"
                  onClick={(event) => event.stopPropagation()}
                  onAuxClick={(event) => event.stopPropagation()}
                >
                  {job.title || labels[job.jobType]}
                  <span className="mt-1 block break-all text-xs font-normal text-muted-foreground">
                    {[
                      job.branchName,
                      job.prNumber && `PR #${job.prNumber}`,
                      showTrigger && job.commitHash?.slice(0, 7),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </Link>
              </TableCell>
              <TableCell>
                <JobStatusBadge status={job.status} />
              </TableCell>
              <TableCell>
                <Badge variant="outline" className="whitespace-nowrap">
                  {labels[job.jobType] || job.jobType}
                </Badge>
              </TableCell>
              {showTrigger && (
                <TableCell className="capitalize">{job.triggerSource.toLowerCase()}</TableCell>
              )}
              {!compact && (
                <TableCell>
                  {job.status === "RUNNING" && job.progress !== undefined ? (
                    <div className="flex items-center gap-2 text-xs">
                      <Progress aria-label="Job progress" className="h-1.5 w-16" value={job.progress} />
                      {job.progress}%
                    </div>
                  ) : (
                    "–"
                  )}
                </TableCell>
              )}
              <TableCell>
                <JobDuration ms={job.durationMs} />
              </TableCell>
              <TableCell className="whitespace-nowrap text-muted-foreground">
                <time dateTime={job.createdAt} title={format(new Date(job.createdAt), "PPpp")}>
                  {formatDistanceToNow(new Date(job.createdAt), { addSuffix: true })}
                </time>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
