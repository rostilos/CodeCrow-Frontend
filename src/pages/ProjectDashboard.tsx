import { useState, useEffect, useRef, useCallback } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useDebounce } from "@/hooks/use-debounce";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useParams,
  useNavigate,
  useSearchParams,
  Link,
} from "react-router-dom";
import {
  ArrowLeft,
  BarChart3,
  GitBranch,
  GitCommit,
  Users,
  Key,
  Settings,
  Calendar,
  Activity,
  AlertCircle,
  RefreshCw,
  Info,
  Check,
  ChevronsUpDown,
  CheckCircle,
  CheckCircle2,
  CheckSquare,
  Square,
  FileText,
  Clock,
  Eye,
  AlertTriangle,
  ExternalLink,
  FileCode,
  Database,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { authUtils } from "@/lib/auth";
import { useWorkspace } from "@/context/WorkspaceContext";
import {
  projectService,
  ProjectDTO,
  VcsProvider,
} from "@/api_service/project/projectService";
import { useToast } from "@/hooks/use-toast";
import DetailedProjectStats, {
  DetailedProjectStatsData,
} from "@/components/DetailedProjectStats";
import { analysisService } from "@/api_service/analysis/analysisService";
import { usePermissions } from "@/hooks/usePermissions";
import { ReviewChecksPanel } from "@/components/ReviewChecksPanel";
import IssuesByFileDisplay from "@/components/IssuesByFileDisplay";
import IssueFilterPanel, { IssueFilters } from "@/components/IssueFilterPanel";
import JobsList from "@/components/JobsList";
import PartialAnalysesSection from "@/components/PartialAnalysesSection";
import { useWorkspaceRoutes } from "@/hooks/useWorkspaceRoutes";
import {
  AnalysisResultBadge,
  AnalysisResultType,
} from "@/components/AnalysisResultBadge";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { QaDocPanel, type QaDocTab } from "@/components/QaDocPanel";
import { GitGraphViewer } from "@/components/GitGraph/GitGraphViewer";
import { RepositoryIndexExplorer } from "@/components/RepositoryIndex/RepositoryIndexExplorer";
import type {
  AnalysisIssue,
  BranchOption,
  PullRequestSummary,
  PullRequestDTO,
  AnalysisIssueSummary,
  SourceAvailabilityResponse,
  QaDocDocumentResponse,
} from "@/api_service/analysis/analysisService";

// Helper function to build VCS PR URL
function buildPrUrl(
  vcsProvider: VcsProvider | null | undefined,
  vcsWorkspace: string | undefined,
  repoSlug: string | undefined,
  prNumber: number,
  vcsBaseUrl?: string | null,
): string | null {
  if (!vcsProvider || !vcsWorkspace || !repoSlug) return null;

  switch (vcsProvider) {
    case "BITBUCKET_CLOUD":
      return `https://bitbucket.org/${vcsWorkspace}/${repoSlug}/pull-requests/${prNumber}`;
    case "GITHUB":
      return `https://github.com/${vcsWorkspace}/${repoSlug}/pull/${prNumber}`;
    case "GITLAB":
      return `${vcsBaseUrl?.trim().replace(/\/+$/, "") || "https://gitlab.com"}/${vcsWorkspace}/${repoSlug}/-/merge_requests/${prNumber}`;
    default:
      return null;
  }
}

function readQaDocTab(value: string | null): QaDocTab | undefined {
  return value === "overview" || value === "test-cases" || value === "environment"
    ? value
    : undefined;
}

// Build URL for viewing a specific commit on the VCS platform
function buildCommitUrl(
  vcsProvider: VcsProvider | null | undefined,
  vcsWorkspace: string | undefined,
  repoSlug: string | undefined,
  commitHash: string,
  vcsBaseUrl?: string | null,
): string | null {
  if (!vcsProvider || !vcsWorkspace || !repoSlug || !commitHash) return null;

  switch (vcsProvider) {
    case "BITBUCKET_CLOUD":
      return `https://bitbucket.org/${vcsWorkspace}/${repoSlug}/commits/${commitHash}`;
    case "GITHUB":
      return `https://github.com/${vcsWorkspace}/${repoSlug}/commit/${commitHash}`;
    case "GITLAB":
      return `${vcsBaseUrl?.trim().replace(/\/+$/, "") || "https://gitlab.com"}/${vcsWorkspace}/${repoSlug}/-/commit/${commitHash}`;
    default:
      return null;
  }
}

// Helper to get repo slug from project (handles both field names)
function getRepoSlug(project: ProjectDTO | null): string | undefined {
  return project?.projectVcsRepoSlug || project?.projectRepoSlug;
}

const DASHBOARD_SUB_TABS = [
  "preview",
  "issues",
  "activity",
  "partial",
  "qa-doc",
  "checks",
  "graph",
  "source",
  "repository-index",
] as const;

type DashboardSubTab = (typeof DASHBOARD_SUB_TABS)[number];

function isDashboardSubTab(value: string | null): value is DashboardSubTab {
  return !!value && DASHBOARD_SUB_TABS.includes(value as DashboardSubTab);
}

export default function ProjectDashboard() {
  const { workspaceSlug, namespace } = useParams();
  const { currentWorkspace } = useWorkspace();
  if (workspaceSlug !== currentWorkspace?.slug) return null;
  return <ProjectDashboardContent key={`${workspaceSlug}/${namespace}`} />;
}

function ProjectDashboardContent() {
  const { namespace } = useParams();
  const navigate = useNavigate();
  const routes = useWorkspaceRoutes();
  const [searchParams, setSearchParams] = useSearchParams();
  const { currentWorkspace } = useWorkspace();
  const { toast } = useToast();
  const [project, setProject] = useState<ProjectDTO | null>(null);
  const [detailedStats, setDetailedStats] =
    useState<DetailedProjectStatsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [statsLoading, setStatsLoading] = useState(true);
  const [analysisIssues, setAnalysisIssues] = useState<AnalysisIssue[]>([]);
  const [issueSummary, setIssueSummary] = useState<AnalysisIssueSummary | null>(
    null,
  );
  const [selectedPR, setSelectedPR] = useState<
    PullRequestSummary | PullRequestDTO | null
  >(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const analysisRequest = useRef(0);
  const [maxVersion, setMaxVersion] = useState<number>(1);
  const [availableVersions, setAvailableVersions] = useState<number[]>([]);
  const [partialVersions, setPartialVersions] = useState<number[]>([]);
  const [analysisStatus, setAnalysisStatus] = useState<string | null>(null);
  const isPartialAnalysis = analysisStatus === "PARTIAL";
  const [selectedVersion, setSelectedVersion] = useState<number>(1);
  const [versionCommitHash, setVersionCommitHash] = useState<string | null>(
    null,
  );
  const [filters, setFilters] = useState<IssueFilters>({
    severity: "ALL",
    status: "open",
    category: "ALL",
    filePath: "",
    author: "",
    dateFrom: undefined,
    dateTo: undefined,
  });
  const [selectedBranch, setSelectedBranch] = useState<string | null>(null);
  const [selectedBranchOption, setSelectedBranchOption] = useState<BranchOption | null>(null);
  const [branchIssues, setBranchIssues] = useState<AnalysisIssue[]>([]);
  const [branchLoading, setBranchLoading] = useState(false);
  const [branchIssuesPage, setBranchIssuesPage] = useState(1);
  const [branchIssuesTotalCount, setBranchIssuesTotalCount] = useState(0);
  const [branchIssuesPageSize] = useState(50);
  const branchIssuesLoaded = useRef(false);
  const { canManageWorkspace, canReview } = usePermissions();
  const [selectOpen, setSelectOpen] = useState(false);
  const [selectorTab, setSelectorTab] = useState<"branch" | "pr">("branch");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectionType, setSelectionType] = useState<"branch" | "pr">(() => searchParams.has("prId") || searchParams.has("prNumber") ? "pr" : "branch");
  const [branchStats, setBranchStats] =
    useState<DetailedProjectStatsData | null>(null);
  const [selectedIssues, setSelectedIssues] = useState<Set<string>>(new Set());
  const [bulkUpdating, setBulkUpdating] = useState(false);
  const [prTab, setPrTab] = useState<DashboardSubTab>(() => searchParams.get("reviewCheckId") || searchParams.get("subTab") === "checks" ? "checks" : "preview");
  const [branchTab, setBranchTab] = useState<DashboardSubTab>("preview");
  const [analysisSummary, setAnalysisSummary] = useState<string | null>(null);
  const [jobsRefreshKey, setJobsRefreshKey] = useState(0);
  const [sourceAvailability, setSourceAvailability] =
    useState<SourceAvailabilityResponse | null>(null);
  const [qaDoc, setQaDoc] = useState<QaDocDocumentResponse | null>(null);
  const [qaDocLoading, setQaDocLoading] = useState(false);
  const [qaDocError, setQaDocError] = useState<string | null>(null);

  const workspaceSlug = currentWorkspace?.slug;
  const queryClient = useQueryClient();
  const selectorKey = ["project-selector", authUtils.getUser()?.id, workspaceSlug, namespace];
  const defaultBranchName = project?.defaultBranchStats?.branchName;
  const delayedSearch = useDebounce(searchQuery.trim(), 300);
  const debouncedSearch = searchQuery.trim() ? delayedSearch : "";
  const branchSearch = selectOpen && selectorTab === "branch" ? debouncedSearch : "";
  const prSearch = selectOpen && selectorTab === "pr" ? debouncedSearch : "";
  const branchOptions = useInfiniteQuery({
    queryKey: [...selectorKey, "branch", branchSearch],
    enabled: Boolean(workspaceSlug && namespace),
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      analysisService.getBranchOptions(workspaceSlug!, namespace!, pageParam, branchSearch, signal),
    getNextPageParam: (lastPage, _, lastPageParam) => lastPage.hasNext ? lastPageParam + 1 : undefined,
    staleTime: 30_000,
  });
  const prOptions = useInfiniteQuery({
    queryKey: [...selectorKey, "pr", prSearch],
    enabled: Boolean(workspaceSlug && namespace),
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      analysisService.getPullRequests(workspaceSlug!, namespace!, pageParam, 50, { search: prSearch, signal }),
    getNextPageParam: (lastPage) =>
      lastPage.currentPage < lastPage.totalPages ? lastPage.currentPage + 1 : undefined,
    staleTime: 30_000,
  });
  const branches = branchOptions.data?.pages.flatMap((page) => page.content) ?? [];
  const pullRequests = prOptions.data?.pages.flatMap((page) => page.content) ?? [];
  const selectorOptions = selectorTab === "branch" ? branchOptions : prOptions;
  const searchPending = searchQuery.trim() !== debouncedSearch;
  const selectedBranchStatus = (branches.find((branch) => branch.name === selectedBranch) ??
    (selectedBranchOption?.name === selectedBranch ? selectedBranchOption : null))?.analysisResult;

  const loadQaDocForPR = useCallback(
    async (prNumber: number) => {
      if (!currentWorkspace || !namespace) return;

      setQaDocLoading(true);
      setQaDocError(null);
      try {
        const response = await analysisService.getLatestQaDoc(
          currentWorkspace.slug,
          namespace,
          prNumber,
        );
        setQaDoc(response);
      } catch (error: any) {
        console.error("Failed to load QA doc:", error);
        setQaDoc(null);
        setQaDocError(error.message || "Could not load QA documentation");
      } finally {
        setQaDocLoading(false);
      }
    },
    [currentWorkspace, namespace],
  );

  useEffect(() => {
    loadProject();

    // Load source availability for conditional Source Code tab
    if (currentWorkspace && namespace) {
      analysisService
        .getSourceAvailability(currentWorkspace.slug, namespace)
        .then(setSourceAvailability)
        .catch(() => {
          /* non-critical */
        });
    }

    // Read filters from URL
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
      ["HIGH", "MEDIUM", "LOW", "ALL"].includes(severityParam.toUpperCase())
    ) {
      newFilters.severity = severityParam.toUpperCase();
    }

    const statusParam = searchParams.get("status")?.toLowerCase();
    if (statusParam === "all") {
      newFilters.status = "ALL";
    } else if (statusParam === "open" || statusParam === "resolved") {
      newFilters.status = statusParam;
    }

    const categoryParam = searchParams.get("category");
    if (categoryParam) {
      newFilters.category = categoryParam.toUpperCase();
    }
    const reviewCheckId = searchParams.get("reviewCheckId");

    const fileParam = searchParams.get("filePath");
    if (fileParam) {
      newFilters.filePath = fileParam;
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

    // Check if returnTab is set (coming back from issue detail page) or subTab (persisted tab)
    const returnTab =
      searchParams.get("returnTab") || searchParams.get("subTab");
    if (reviewCheckId) {
      setPrTab("checks");
    } else if (isDashboardSubTab(returnTab)) {
      setBranchTab(returnTab === "checks" ? "preview" : returnTab);
      setPrTab(returnTab === "partial" ? "preview" : returnTab);
      // Clean up one-time returnTab param, persist as subTab for browser back
      if (searchParams.has("returnTab")) {
        const cleanParams = new URLSearchParams(searchParams);
        cleanParams.delete("returnTab");
        if (returnTab !== "preview") {
          cleanParams.set("subTab", returnTab);
        }
        setSearchParams(cleanParams, { replace: true });
      }
    } else {
      // Auto-switch to issues tab if any filter is set (e.g., from VCS severity link)
      const hasActiveFilter =
        severityParam || statusParam || categoryParam || fileParam;
      if (hasActiveFilter) {
        // Set the tab to 'issues' for both branch and PR views
        setBranchTab("issues");
        setPrTab("issues");
      }
    }

    // Restore branch selection from URL
    const urlBranch = searchParams.get("branch");
    if (urlBranch) {
      setSelectionType("branch");
      setSelectedBranch(urlBranch);
      loadBranchData(urlBranch);
    }
  }, [namespace, currentWorkspace]);

  const urlPrId = searchParams.get("prId");
  const urlPrNumber = searchParams.get("prNumber");
  const urlVersion = searchParams.get("version");

  const prLookupKey = [...selectorKey, "selected-pr", urlPrId, urlPrNumber];
  const linkedPR = useQuery({
    queryKey: prLookupKey,
    enabled: Boolean(workspaceSlug && namespace && (urlPrId || urlPrNumber)),
    queryFn: async ({ signal }) => {
      const result = await analysisService.getPullRequests(workspaceSlug!, namespace!, 1, 1, {
        prId: urlPrId || undefined,
        prNumber: urlPrId ? undefined : urlPrNumber || undefined,
        signal,
      });
      return result.content[0] ?? null;
    },
    staleTime: Infinity,
  });

  useEffect(() => {
    if (!urlPrId && !urlPrNumber) return;
    setSelectionType("pr");
    setSelectedPR(linkedPR.data ?? null);
    if (linkedPR.data) {
      loadAnalysisIssuesForPR(linkedPR.data, urlVersion ? parseInt(urlVersion) : undefined);
    } else {
      analysisRequest.current++;
      setAnalysisLoading(false);
    }
  }, [urlPrId, urlPrNumber, urlVersion, linkedPR.data, workspaceSlug, namespace]);

  const firstBranch = !branchSearch ? branchOptions.data?.pages[0]?.content[0]?.name : undefined;
  useEffect(() => {
    if (!firstBranch || urlPrId || urlPrNumber || searchParams.get("branch")) return;
    setSelectedBranch(firstBranch);
    setSelectionType("branch");
    loadBranchData(firstBranch);
    const params = new URLSearchParams(searchParams);
    params.set("branch", firstBranch);
    setSearchParams(params, { replace: true });
  }, [firstBranch, urlPrId, urlPrNumber, searchParams, setSearchParams]);

  useEffect(() => {
    if (selectionType === "pr" && selectedPR && prTab === "qa-doc") {
      loadQaDocForPR(selectedPR.prNumber);
      return;
    }

    if (selectionType !== "pr") {
      setQaDoc(null);
      setQaDocError(null);
      setQaDocLoading(false);
    }
  }, [selectionType, selectedPR?.prNumber, prTab, loadQaDocForPR]);

  // Lazy load branch issues when switching to Issues tab
  useEffect(() => {
    if (
      selectionType === "branch" &&
      branchTab === "issues" &&
      selectedBranch &&
      !branchLoading &&
      !branchIssuesLoaded.current
    ) {
      branchIssuesLoaded.current = true;
      loadBranchIssues(selectedBranch, 1, false);
    }
  }, [branchTab, selectionType, selectedBranch, branchLoading]);

  // Persist active sub-tab in URL for browser back button support
  useEffect(() => {
    const currentSubTab = selectionType === "branch" ? branchTab : prTab;
    const urlSubTab = searchParams.get("subTab") || "preview";
    if (currentSubTab !== urlSubTab) {
      const newParams = new URLSearchParams(searchParams);
      if (currentSubTab !== "checks") newParams.delete("reviewCheckId");
      if (currentSubTab !== "preview") {
        newParams.set("subTab", currentSubTab);
      } else {
        newParams.delete("subTab");
      }
      setSearchParams(newParams, { replace: true });
    }
  }, [branchTab, prTab, selectionType]);

  const activeTab = searchParams.get("tab") || "analysis";

  const handleTabChange = (value: string) => {
    const newParams = new URLSearchParams(searchParams);
    newParams.set("tab", value);
    setSearchParams(newParams);
  };

  const loadProject = async () => {
    if (!namespace || !currentWorkspace) return;
    try {
      setLoading(true);
      const proj = await projectService.getProjectByNamespace(
        currentWorkspace.slug,
        namespace,
      );
      setProject(proj);
    } catch (error: any) {
      toast({
        title: "Failed to load project",
        description: error.message || "Could not retrieve project details",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const loadDetailedStats = async () => {
    if (!namespace || !currentWorkspace) return;
    try {
      setStatsLoading(true);
      const stats = await analysisService.getProjectDetailedStats(
        currentWorkspace.slug,
        namespace,
      );
      // Map issuesByType to individual fields if present
      const mappedStats: DetailedProjectStatsData = {
        ...stats,
        securityIssues:
          stats.issuesByType?.security ?? stats.securityIssues ?? 0,
        qualityIssues: stats.issuesByType?.quality ?? stats.qualityIssues ?? 0,
        performanceIssues:
          stats.issuesByType?.performance ?? stats.performanceIssues ?? 0,
        styleIssues: stats.issuesByType?.style ?? stats.styleIssues ?? 0,
        infoIssues: stats.issuesBySeverity?.INFO ?? 0,
      };
      setDetailedStats(mappedStats);
    } catch (error: any) {
      console.warn("Failed to load detailed stats:", error);
      // Don't show error toast for stats, just log it
    } finally {
      setStatsLoading(false);
    }
  };

  const loadBranchData = async (branchName: string) => {
    if (!currentWorkspace || !namespace) return;

    setBranchLoading(true);
    setStatsLoading(true);
    try {
      // Only load stats initially - issues will be loaded lazily when Issues tab is selected
      const stats = await analysisService.getProjectDetailedStats(
        currentWorkspace.slug,
        namespace,
        branchName,
      );
      // Map issuesByType to individual fields if present
      const mappedStats: DetailedProjectStatsData = {
        ...stats,
        securityIssues:
          stats.issuesByType?.security ?? stats.securityIssues ?? 0,
        qualityIssues: stats.issuesByType?.quality ?? stats.qualityIssues ?? 0,
        performanceIssues:
          stats.issuesByType?.performance ?? stats.performanceIssues ?? 0,
        styleIssues: stats.issuesByType?.style ?? stats.styleIssues ?? 0,
        infoIssues: stats.issuesBySeverity?.INFO ?? 0,
      };
      setBranchStats(mappedStats);
      // Clear previous issues - will be loaded when Issues tab is clicked
      setBranchIssues([]);
      branchIssuesLoaded.current = false;
    } catch (error: any) {
      console.error("Failed to load branch data:", error);
      toast({
        title: "Error loading branch data",
        description: error.message || "Could not load branch information",
        variant: "destructive",
      });
    } finally {
      setBranchLoading(false);
      setStatsLoading(false);
    }
  };

  const loadAnalysisIssuesForPR = async (
    pr: PullRequestSummary | PullRequestDTO,
    version?: number,
  ) => {
    if (!currentWorkspace || !namespace) return;

    const request = ++analysisRequest.current;
    setAnalysisLoading(true);
    setAnalysisError(null);
    setSelectedVersion(version ?? 0);
    setAnalysisIssues([]);
    setIssueSummary(null);
    setAnalysisStatus(null);
    setAnalysisSummary(null);
    setVersionCommitHash(null);
    setAvailableVersions([]);
    setPartialVersions([]);
    setSelectedIssues(new Set());

    try {
      const response = await analysisService.getAnalysisIssues(
        currentWorkspace.slug,
        namespace,
        String(pr.prNumber),
        version,
      );
      if (request !== analysisRequest.current) return;
      setAnalysisIssues(response.issues);
      setIssueSummary(response.summary);
      setMaxVersion(response.maxVersion ?? 0);
      setAvailableVersions(response.availableVersions ?? []);
      setPartialVersions(response.partialVersions ?? []);
      setAnalysisStatus(response.analysisStatus ?? null);
      setAnalysisSummary(response.analysisSummary || null);
      setVersionCommitHash(response.commitHash || null);

      // Set version to what was actually loaded (version param or latest)
      const loadedVersion =
        response.currentVersion ?? response.maxVersion ?? 0;
      setSelectedVersion(loadedVersion);
    } catch (error: any) {
      if (request !== analysisRequest.current) return;
      console.error("Failed to load analysis issues:", error);
      setAnalysisError(error.message || "Could not load this PR analysis.");
      setAnalysisIssues([]);
      setIssueSummary(null);
      setMaxVersion(1);
      setAvailableVersions([]);
      setPartialVersions([]);
      setAnalysisStatus(null);
      setAnalysisSummary(null);
      setVersionCommitHash(null);
    } finally {
      if (request === analysisRequest.current) setAnalysisLoading(false);
    }
  };

  const loadBranchIssues = async (
    branchName: string,
    page: number = 1,
    append: boolean = false,
    filterOverrides?: IssueFilters,
  ) => {
    if (!currentWorkspace || !namespace) return;

    // Use passed filters or current state
    const activeFilters = filterOverrides || filters;

    try {
      setBranchLoading(true);
      const response = await analysisService.getBranchIssues(
        currentWorkspace.slug,
        namespace,
        branchName,
        activeFilters.status || "open",
        page,
        branchIssuesPageSize,
        true, // excludeDiff
        {
          severity: activeFilters.severity,
          category: activeFilters.category,
          filePath: activeFilters.filePath,
          dateFrom: activeFilters.dateFrom,
          dateTo: activeFilters.dateTo,
          author: activeFilters.author,
        },
      );
      if (append) {
        setBranchIssues((prev) => [...prev, ...response.issues]);
      } else {
        setBranchIssues(response.issues);
      }
      setBranchIssuesTotalCount(response.total);
      setBranchIssuesPage(page);
    } catch (error: any) {
      console.error("Failed to load branch issues:", error);
      toast({
        title: "Failed to load branch issues",
        description: error.message || "Could not load issues for this branch",
        variant: "destructive",
      });
      setBranchIssues([]);
    } finally {
      setBranchLoading(false);
    }
  };

  const loadMoreBranchIssues = async () => {
    if (selectedBranch && branchIssues.length < branchIssuesTotalCount) {
      await loadBranchIssues(selectedBranch, branchIssuesPage + 1, true);
    }
  };

  // Comprehensive refresh handler that reloads all data
  const handleRefreshAll = async () => {
    if (!namespace || !currentWorkspace) return;

    setAnalysisLoading(true);
    try {
      // Run independent loads in parallel for better performance
      const refreshPromises: Promise<any>[] = [
        queryClient.invalidateQueries({ queryKey: selectorKey, predicate: (query) =>
          query.queryKey[selectorKey.length] !== "selected-pr" }),
        loadDetailedStats(),
      ];

      // If a branch is currently selected, also refresh branch-specific data
      if (selectionType === "branch" && selectedBranch) {
        refreshPromises.push(loadBranchData(selectedBranch));
        // Also refresh branch issues if on issues tab
        if (branchTab === "issues") {
          refreshPromises.push(loadBranchIssues(selectedBranch, 1, false));
        }
      }

      // If a PR is currently selected, refresh its issues
      if (selectionType === "pr" && selectedPR) {
        refreshPromises.push(
          loadAnalysisIssuesForPR(selectedPR, selectedVersion),
        );
        if (prTab === "qa-doc") {
          refreshPromises.push(loadQaDocForPR(selectedPR.prNumber));
        }
      }

      await Promise.all(refreshPromises);

      // Trigger JobsList refresh
      setJobsRefreshKey((prev) => prev + 1);

      toast({
        title: "Refreshed",
        description: "All data has been updated",
      });
    } catch (error: any) {
      console.error("Failed to refresh data:", error);
      toast({
        title: "Refresh failed",
        description: error.message || "Could not refresh data",
        variant: "destructive",
      });
    } finally {
      setAnalysisLoading(false);
    }
  };

  const handlePRChange = async (pr: PullRequestSummary | PullRequestDTO) => {
    setSelectedPR(pr);
    setSearchQuery("");
    setSelectOpen(false);
    setSelectionType("pr");

    // Reset filters when changing PR
    const defaultFilters: IssueFilters = {
      severity: "ALL",
      status: "open",
      category: "ALL",
      filePath: "",
      author: "",
      dateFrom: undefined,
      dateTo: undefined,
    };
    setFilters(defaultFilters);

    // Update URL with prId (remove filter params)
    const newParams = new URLSearchParams();
    newParams.set("prId", String(pr.id));
    queryClient.setQueryData([...selectorKey, "selected-pr", String(pr.id), null], pr);
    setSearchParams(newParams);
  };

  const handleBranchChange = async (option: BranchOption) => {
    const branchName = option.name;
    setSelectedBranchOption(option);
    setSelectedBranch(branchName);
    setSearchQuery("");
    setSelectOpen(false);
    setSelectionType("branch");

    // Reset filters when changing branch
    const defaultFilters: IssueFilters = {
      severity: "ALL",
      status: "open",
      category: "ALL",
      filePath: "",
      author: "",
      dateFrom: undefined,
      dateTo: undefined,
    };
    setFilters(defaultFilters);

    // Reset pagination
    setBranchIssuesPage(1);
    setBranchIssuesTotalCount(0);

    // Update URL with branch (remove filter params)
    const newParams = new URLSearchParams();
    newParams.set("branch", branchName);
    setSearchParams(newParams);

    await loadBranchData(branchName);

    // If we are on the issues tab, also load the issues for the new branch
    if (branchTab === "issues") {
      await loadBranchIssues(branchName, 1, false);
    }
  };

  const handleVersionChange = (version: string) => {
    const versionNum = parseInt(version);
    setSelectedVersion(versionNum);

    // Reset filters when changing version
    const defaultFilters: IssueFilters = {
      severity: "ALL",
      status: "open",
      category: "ALL",
      filePath: "",
      author: "",
      dateFrom: undefined,
      dateTo: undefined,
    };
    setFilters(defaultFilters);

    // Update URL params to persist version selection (remove filter params)
    if (selectedPR) {
      const params = new URLSearchParams();
      params.set("prId", String(selectedPR.id));
      params.set("version", String(versionNum));
      setSearchParams(params);
    }
  };

  const handleBranchSelect = (branchName: string) => {
    loadBranchIssues(branchName);
  };

  // Helper to clear filters and URL params when switching to preview tab
  const clearFiltersAndSwitchToPreview = useCallback(
    (type: "branch" | "pr") => {
      const defaultFilters: IssueFilters = {
        severity: "ALL",
        status: "open",
        category: "ALL",
        filePath: "",
        author: "",
        dateFrom: undefined,
        dateTo: undefined,
      };
      setFilters(defaultFilters);

      // Remove filter params from URL but keep selection params
      const newParams = new URLSearchParams();
      if (type === "branch" && selectedBranch) {
        newParams.set("branch", selectedBranch);
        setBranchTab("preview");
      } else if (type === "pr" && selectedPR) {
        newParams.set("prId", String(selectedPR.id));
        if (selectedVersion > 1) {
          newParams.set("version", String(selectedVersion));
        }
        setPrTab("preview");
      }
      setSearchParams(newParams);
    },
    [selectedBranch, selectedPR, selectedVersion, setSearchParams],
  );

  const handleFiltersChange = useCallback(
    (newFilters: IssueFilters) => {
      setFilters(newFilters);

      // Update URL params
      const newParams = new URLSearchParams(searchParams);


      if (newFilters.severity !== "ALL") {
        newParams.set("severity", newFilters.severity);
      } else {
        newParams.delete("severity");
      }

      // Only add status to URL if it's not the default 'open'
      if (newFilters.status !== "open") {
        newParams.set("status", newFilters.status);
      } else {
        newParams.delete("status");
      }

      if (newFilters.category !== "ALL") {
        newParams.set("category", newFilters.category);
      } else {
        newParams.delete("category");
      }

      if (newFilters.filePath) {
        newParams.set("filePath", newFilters.filePath);
      } else {
        newParams.delete("filePath");
      }

      if (newFilters.author) {
        newParams.set("author", newFilters.author);
      } else {
        newParams.delete("author");
      }

      if (newFilters.dateFrom) {
        newParams.set("dateFrom", newFilters.dateFrom.toISOString());
      } else {
        newParams.delete("dateFrom");
      }

      if (newFilters.dateTo) {
        newParams.set("dateTo", newFilters.dateTo.toISOString());
      } else {
        newParams.delete("dateTo");
      }

      setSearchParams(newParams);

      // Reload branch issues from backend with new filters when in branch mode
      if (
        selectionType === "branch" &&
        selectedBranch &&
        branchTab === "issues"
      ) {
        setBranchIssuesPage(1);
        loadBranchIssues(selectedBranch, 1, false, newFilters);
      }
    },
    [searchParams, selectionType, selectedBranch, branchTab, setSearchParams],
  );

  const showAllPrIssues = () => {
    handleFiltersChange({
      severity: "ALL",
      status: "ALL",
      category: "ALL",
      filePath: "",
      author: "",
    });
    setPrTab("issues");
  };

  const handleUpdateIssueStatus = async (
    issueId: string,
    newStatus: "open" | "resolved",
  ) => {
    if (!currentWorkspace || !namespace) return;

    try {
      const isResolved = newStatus === "resolved";
      // Find the issue to get its commit hash for context
      const issueToUpdate = analysisIssues.find((i) => i.id === issueId);
      const commitHash =
        issueToUpdate?.commitHash || selectedPR?.commitHash || undefined;
      // Use selected PR number if available
      const prNumber = selectedPR?.prNumber || undefined;

      const response = await analysisService.updateIssueStatus(
        currentWorkspace.slug,
        namespace,
        issueId,
        isResolved,
        undefined, // comment
        isResolved ? prNumber : undefined,
        isResolved ? commitHash : undefined,
      );

      // Update the issue in local state
      setAnalysisIssues((prev) =>
        prev.map((issue) =>
          issue.id === issueId ? { ...issue, status: newStatus } : issue,
        ),
      );

      if (response.success && response.analysisId && response.analysisResult !== undefined) {
        void queryClient.invalidateQueries({
          queryKey: selectorKey,
          predicate: (query) => query.queryKey[selectorKey.length] !== "selected-pr",
        });
        // Update selectedPR if it's a PullRequestDTO with analysisResult
        if (selectedPR && "analysisResult" in selectedPR) {
          setSelectedPR((prev) => {
            if (!prev || !("analysisResult" in prev)) return prev;
            return {
              ...prev,
              analysisResult: response.analysisResult,
              totalIssues: response.totalIssues,
              highSeverityCount: response.highSeverityCount,
              mediumSeverityCount: response.mediumSeverityCount,
              lowSeverityCount: response.lowSeverityCount,
              infoSeverityCount: response.infoSeverityCount,
            };
          });
        }
      }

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
    if (selectedIssues.size === currentFilteredIssues.length) {
      setSelectedIssues(new Set());
    } else {
      setSelectedIssues(new Set(currentFilteredIssues.map((i) => i.id)));
    }
  };

  const handleBulkStatusUpdate = async (newStatus: "open" | "resolved") => {
    if (!currentWorkspace || !namespace || selectedIssues.size === 0) return;

    setBulkUpdating(true);
    try {
      const isResolved = newStatus === "resolved";
      const result = await analysisService.bulkUpdateIssueStatus(
        currentWorkspace.slug,
        namespace,
        Array.from(selectedIssues),
        isResolved,
      );

      // Update local state for successful updates
      if (selectionType === "branch" && branchTab === "issues") {
        // Update branch issues state
        setBranchIssues((prev) =>
          prev.map((issue) =>
            selectedIssues.has(issue.id) &&
            !result.failedIds.includes(Number(issue.id))
              ? { ...issue, status: newStatus }
              : issue,
          ),
        );
        // Reload branch issues to get updated count and filtered list
        if (selectedBranch) {
          await loadBranchIssues(selectedBranch, 1, false);
          // Also reload stats to update the counter in the tab
          await loadBranchData(selectedBranch);
        }
      } else if (selectionType === "branch") {
        // For branch preview tab, reload branch stats
        if (selectedBranch) {
          await loadBranchData(selectedBranch);
          // Also reload issues if we're in branch mode
          await loadBranchIssues(selectedBranch, 1, false);
        }
      } else {
        // Update PR analysis issues state
        setAnalysisIssues((prev) =>
          prev.map((issue) =>
            selectedIssues.has(issue.id) &&
            !result.failedIds.includes(Number(issue.id))
              ? { ...issue, status: newStatus }
              : issue,
          ),
        );
      }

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

  const getSeverityBadge = (severity: string) => {
    const colors = {
      high: "bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-300",
      medium:
        "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300",
      low: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300",
    };

    return (
      <Badge
        className={colors[severity as keyof typeof colors] || colors.medium}
      >
        {severity.toUpperCase()}
      </Badge>
    );
  };

  // Filter issues by all criteria
  const filteredIssues = analysisIssues.filter((issue) => {
    // Severity filter
    if (filters.severity !== "ALL") {
      const issueSeverity = issue.severity?.toUpperCase();
      if (issueSeverity !== filters.severity) {
        return false;
      }
    }

    // Status filter
    if (filters.status !== "ALL") {
      if (issue.status !== filters.status) {
        return false;
      }
    }

    // Category filter
    if (filters.category !== "ALL") {
      const issueCategory =
        issue.issueCategory?.toUpperCase().replace(/[- ]/g, "_") ||
        "CODE_QUALITY";
      if (issueCategory !== filters.category) {
        return false;
      }
    }

    // Date filter (from)
    if (filters.dateFrom && issue.createdAt) {
      const issueDate = new Date(issue.createdAt);
      const filterDate = new Date(filters.dateFrom);
      filterDate.setHours(0, 0, 0, 0);
      issueDate.setHours(0, 0, 0, 0);
      if (issueDate < filterDate) {
        return false;
      }
    }

    // Date filter (to)
    if (filters.dateTo && issue.createdAt) {
      const issueDate = new Date(issue.createdAt);
      const filterDate = new Date(filters.dateTo);
      filterDate.setHours(23, 59, 59, 999);
      issueDate.setHours(0, 0, 0, 0);
      if (issueDate > filterDate) {
        return false;
      }
    }

    // File path filter
    if (filters.filePath && issue.file) {
      if (!issue.file.toLowerCase().includes(filters.filePath.toLowerCase())) {
        return false;
      }
    }

    // Author filter
    if (filters.author) {
      const authorLower = filters.author.toLowerCase();
      const issueAuthor = issue.vcsAuthorUsername?.toLowerCase() || "";
      if (!issueAuthor.includes(authorLower)) {
        return false;
      }
    }

    return true;
  });

  // Filtered issues based on current selection
  // For branch issues: server returns pre-filtered results for status/severity/category/filePath/dates
  const currentFilteredIssues =
    selectionType === "branch" ? branchIssues : filteredIssues;

  // Total issue count: for branch issues use server total, for PR issues use filtered length
  const currentIssuesTotalCount =
    selectionType === "branch" ? branchIssuesTotalCount : filteredIssues.length;

  const getIssueIcon = (type: string) => {
    switch (type) {
      case "security":
        return <AlertCircle className="h-4 w-4 text-red-500" />;
      case "quality":
        return <Activity className="h-4 w-4 text-blue-500" />;
      case "performance":
        return <BarChart3 className="h-4 w-4 text-orange-500" />;
      default:
        return <AlertCircle className="h-4 w-4 text-gray-500" />;
    }
  };

  const handleGoBack = () => {
    navigate(routes.projects());
  };

  const handleGoToSettings = () => {
    navigate(routes.projectSettings(namespace!));
  };

  const handleSeverityClick = (severity: "HIGH" | "MEDIUM" | "LOW") => {
    if (selectedBranch) {
      navigate(routes.branchIssues(namespace!, selectedBranch, { severity }));
    }
  };

  const handleFileClick = (filename: string) => {
    if (selectedBranch) {
      navigate(
        routes.branchIssues(namespace!, selectedBranch, { filePath: filename }),
      );
    }
  };

  if (loading) {
    return (
      <div className="p-6">
        <div className="space-y-6">
          <div className="h-8 bg-muted/50 rounded-lg w-1/4 animate-pulse"></div>
          <div className="h-4 bg-muted/50 rounded w-1/2 animate-pulse"></div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => (
              <div
                key={i}
                className="h-24 bg-muted/50 rounded-xl animate-pulse"
              ></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="p-6">
        <div className="text-center py-20">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-muted mb-6">
            <AlertCircle className="h-8 w-8 text-muted-foreground" />
          </div>
          <h1 className="text-2xl font-bold mb-2">Project Not Found</h1>
          <p className="text-muted-foreground mb-6">
            The requested project could not be found.
          </p>
          <Button onClick={() => navigate(routes.projects())}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Projects
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-full">
      {/* Page Header */}
      <div className="sticky top-0 z-30 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 border-b border-border/40">
        <div className="container mx-auto px-4 lg:px-6 py-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <h1 className="text-lg font-semibold truncate">{project.name}</h1>
              <span className="text-muted-foreground">/</span>
              <Popover
                open={selectOpen}
                onOpenChange={(open) => {
                  setSelectOpen(open);
                  if (open) setSelectorTab(selectionType);
                  else setSearchQuery("");
                }}
              >
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    aria-expanded={selectOpen}
                    className="max-w-[400px] justify-between h-9"
                    size="sm"
                  >
                    {selectionType === "branch" && selectedBranch ? (
                      <span className="truncate flex items-center gap-2">
                        <GitBranch className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{selectedBranch}</span>
                        {selectedBranchStatus && (
                          <AnalysisResultBadge
                            result={selectedBranchStatus}
                            size="sm"
                            showLabel={false}
                          />
                        )}
                        {defaultBranchName === selectedBranch && (
                          <Badge
                            variant="secondary"
                            className="text-[10px] px-1.5 py-0"
                          >
                            Default
                          </Badge>
                        )}
                      </span>
                    ) : selectionType === "pr" && selectedPR ? (
                      <span className="truncate flex items-center gap-2">
                        <span className="truncate">
                          PR #{selectedPR.prNumber} -{" "}
                          {selectedPR.sourceBranchName
                            ? `${selectedPR.sourceBranchName} → ${selectedPR.targetBranchName}`
                            : selectedPR.targetBranchName}
                        </span>
                        {isPartialAnalysis && <Badge variant="outline" className="border-warning/50 text-warning">Partial</Badge>}
                        {!isPartialAnalysis && "analysisResult" in selectedPR &&
                          selectedPR.analysisResult && (
                            <AnalysisResultBadge
                              result={
                                selectedPR.analysisResult as AnalysisResultType
                              }
                              size="sm"
                              showLabel={false}
                            />
                          )}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">
                        Select branch or PR
                      </span>
                    )}
                    <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[500px] max-w-[calc(100vw-2rem)] p-0" align="start">
                  <Tabs value={selectorTab} onValueChange={(value: "branch" | "pr") => {
                    setSelectorTab(value);
                    setSearchQuery("");
                  }}>
                    <TabsList aria-label="Analysis type" className="m-2 grid grid-cols-2">
                      <TabsTrigger value="branch">Branches</TabsTrigger>
                      <TabsTrigger value="pr">Pull Requests</TabsTrigger>
                    </TabsList>
                    <TabsContent value={selectorTab} className="mt-0">
                      <Command shouldFilter={false} key={selectorTab}>
                        <CommandInput
                          aria-label={selectorTab === "branch" ? "Search branches" : "Search pull requests"}
                          placeholder={selectorTab === "branch" ? "Search branches…" : "Search pull requests…"}
                          value={searchQuery}
                          onValueChange={setSearchQuery}
                        />
                        <CommandList
                          key={debouncedSearch}
                          label={selectorTab === "branch" ? "Branches" : "Pull requests"}
                          aria-busy={searchPending || selectorOptions.isFetching}
                          onScroll={({ currentTarget }) => {
                            const { scrollHeight, scrollTop, clientHeight } = currentTarget;
                            if (scrollHeight - scrollTop - clientHeight < 48 && selectorOptions.hasNextPage &&
                                !searchPending && !selectorOptions.isFetching && !selectorOptions.isFetchNextPageError) {
                              void selectorOptions.fetchNextPage({ cancelRefetch: false });
                            }
                          }}
                        >
                          {!searchPending && (
                            <CommandGroup>
                              {selectorTab === "branch"
                                ? branches.map((branch) => (
                                    <CommandItem
                                      key={branch.name}
                                      value={branch.name}
                                      onSelect={() => handleBranchChange(branch)}
                                      className="text-sm"
                                    >
                                      <GitBranch className="mr-2 h-4 w-4 shrink-0" />
                                      <span className="truncate flex-1">
                                        {branch.name}
                                      </span>
                                      {branch.analysisResult && (
                                        <AnalysisResultBadge
                                          result={branch.analysisResult}
                                          size="sm"
                                          showLabel={false}
                                          className="ml-2"
                                        />
                                      )}
                                      {defaultBranchName === branch.name && (
                                        <Badge
                                          variant="secondary"
                                          className="ml-2 text-[10px]"
                                        >
                                          Default
                                        </Badge>
                                      )}
                                      <Check
                                        className={cn(
                                          "ml-2 h-4 w-4 shrink-0",
                                          selectionType === "branch" &&
                                            selectedBranch === branch.name
                                            ? "opacity-100"
                                            : "opacity-0",
                                        )}
                                      />
                                    </CommandItem>
                                ))
                                : pullRequests.map((pr) => {
                                  const prUrl = buildPrUrl(
                                    project?.vcsProvider,
                                    project?.projectVcsWorkspace,
                                    getRepoSlug(project),
                                    pr.prNumber,
                                    project?.vcsBaseUrl,
                                  );
                                  return (
                                    <CommandItem
                                      key={pr.id}
                                      value={String(pr.id)}
                                      onSelect={() => handlePRChange(pr)}
                                      className="text-sm"
                                    >
                                      <GitBranch className="mr-2 h-4 w-4 shrink-0" />
                                      <span className="truncate flex-1">
                                        PR #{pr.prNumber} -{" "}
                                        {pr.sourceBranchName
                                          ? `${pr.sourceBranchName} → ${pr.targetBranchName}`
                                          : pr.targetBranchName}
                                      </span>
                                      {pr.analysisResult && (
                                        <AnalysisResultBadge
                                          result={
                                            pr.analysisResult as AnalysisResultType
                                          }
                                          size="sm"
                                          showLabel={false}
                                          className="ml-2"
                                        />
                                      )}
                                      {prUrl && (
                                        <a
                                          href={prUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          onClick={(e) => e.stopPropagation()}
                                          className="ml-2 text-muted-foreground hover:text-primary"
                                          title="Open in VCS"
                                        >
                                          <ExternalLink className="h-3 w-3" />
                                        </a>
                                      )}
                                      <Check
                                        className={cn(
                                          "ml-2 h-4 w-4 shrink-0",
                                          selectionType === "pr" &&
                                            selectedPR?.id === pr.id
                                            ? "opacity-100"
                                            : "opacity-0",
                                        )}
                                      />
                                    </CommandItem>
                                  );
                                })
                              }
                            </CommandGroup>
                          )}
                        </CommandList>
                      </Command>
                      {(searchPending || selectorOptions.isPending || selectorOptions.isFetchingNextPage) && (
                        <p role="status" className="p-3 text-center text-sm text-muted-foreground">Loading…</p>
                      )}
                      {!searchPending && selectorOptions.isError && (
                        <Button variant="ghost" className="w-full" onClick={() => {
                          if (selectorOptions.isFetchNextPageError) void selectorOptions.fetchNextPage();
                          else void selectorOptions.refetch();
                        }}>
                          Could not load results. Retry
                        </Button>
                      )}
                      {!searchPending && selectorOptions.isSuccess &&
                        (selectorTab === "branch" ? branches.length === 0 : pullRequests.length === 0) && (
                          <p role="status" className="p-3 text-center text-sm text-muted-foreground">No results found.</p>
                      )}
                      {!searchPending && selectorOptions.hasNextPage && !selectorOptions.isFetching &&
                        !selectorOptions.isFetchNextPageError && (
                          <Button variant="ghost" className="w-full"
                            onClick={() => void selectorOptions.fetchNextPage({ cancelRefetch: false })}>
                            Load more
                          </Button>
                      )}
                    </TabsContent>
                  </Tabs>
                </PopoverContent>
              </Popover>
              {selectionType === "pr" && (
                <span className="text-sm text-muted-foreground">
                  {currentIssuesTotalCount} issue
                  {currentIssuesTotalCount !== 1 ? "s" : ""}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                onClick={handleRefreshAll}
                disabled={analysisLoading}
                size="sm"
              >
                <RefreshCw
                  className={`h-4 w-4 mr-2 ${analysisLoading ? "animate-spin" : ""}`}
                />
                Refresh
              </Button>
              {canManageWorkspace() && (
                <Button variant="outline" size="sm" asChild>
                  <Link to={routes.projectSettings(namespace!)}>
                    <Settings className="h-4 w-4 mr-2" />
                    Settings
                  </Link>
                </Button>
              )}
            </div>
          </div>

          {/* Tabs Row - Always visible */}
          <div className="flex items-center justify-between mt-6 lg:mt-8 -mb-4">
            <div className="flex items-center gap-6 overflow-x-auto whitespace-nowrap">
              <button
                onClick={() => clearFiltersAndSwitchToPreview(selectionType)}
                className={`pb-3 text-base font-medium transition-colors relative ${
                  (selectionType === "branch" ? branchTab : prTab) === "preview"
                    ? "text-orange-500 !font-bold"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Preview
                {(selectionType === "branch" ? branchTab : prTab) ===
                  "preview" && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-500" />
                )}
              </button>
              <button
                onClick={() =>
                  selectionType === "branch"
                    ? setBranchTab("issues")
                    : setPrTab("issues")
                }
                className={`pb-3 text-base font-medium transition-colors relative flex items-center gap-2 ${
                  (selectionType === "branch" ? branchTab : prTab) === "issues"
                    ? "text-orange-500 !font-bold"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Issues
                {selectionType === "branch" && selectedBranch && (
                  <Badge variant="secondary" className="h-5 px-1.5 text-xs">
                    {branchTab === "issues" && branchIssuesTotalCount > 0
                      ? branchIssuesTotalCount
                      : branchStats?.totalIssues || 0}
                  </Badge>
                )}
                {selectionType === "pr" &&
                  selectedPR &&
                  currentFilteredIssues.length > 0 && (
                    <Badge variant="secondary" className="h-5 px-1.5 text-xs">
                      {currentFilteredIssues.length}
                    </Badge>
                  )}
                {(selectionType === "branch" ? branchTab : prTab) ===
                  "issues" && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-500" />
                )}
              </button>
              {selectionType === "pr" && <button onClick={() => setPrTab("checks")}
                className={`pb-3 text-base font-medium transition-colors relative ${prTab === "checks" ? "text-orange-500 !font-bold" : "text-muted-foreground hover:text-foreground"}`}>
                Dependency security
                {prTab === "checks" && <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-500" />}
              </button>}
              <button
                onClick={() =>
                  selectionType === "branch"
                    ? setBranchTab("activity")
                    : setPrTab("activity")
                }
                className={`pb-3 text-base font-medium transition-colors relative ${
                  (selectionType === "branch" ? branchTab : prTab) ===
                  "activity"
                    ? "text-orange-500 !font-bold"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Activity
                {(selectionType === "branch" ? branchTab : prTab) ===
                  "activity" && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-500" />
                )}
              </button>
              {selectionType === "branch" && <button
                onClick={() => setBranchTab("partial")}
                className={`pb-3 text-base font-medium transition-colors relative flex items-center gap-2 ${
                  branchTab === "partial"
                    ? "text-orange-500 !font-bold"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Partial analyses
                {branchTab === "partial" && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-500" />
                )}
              </button>}
              <button
                onClick={() =>
                  selectionType === "branch"
                    ? setBranchTab("qa-doc")
                    : setPrTab("qa-doc")
                }
                className={`pb-3 text-base font-medium transition-colors relative flex items-center gap-2 ${
                  (selectionType === "branch" ? branchTab : prTab) ===
                  "qa-doc"
                    ? "text-orange-500 !font-bold"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                QA Doc
                {(selectionType === "branch" ? branchTab : prTab) ===
                  "qa-doc" && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-500" />
                )}
              </button>
              <button
                onClick={() =>
                  selectionType === "branch"
                    ? setBranchTab("graph")
                    : setPrTab("graph")
                }
                className={`pb-3 text-base font-medium transition-colors relative flex items-center gap-2 ${
                  (selectionType === "branch" ? branchTab : prTab) === "graph"
                    ? "text-orange-500 !font-bold"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <GitCommit className="h-3.5 w-3.5" />
                Git Graph
                {(selectionType === "branch" ? branchTab : prTab) ===
                  "graph" && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-500" />
                )}
              </button>
              {/* Source Code tab — only shown when selected branch/PR has source snapshots */}
              {sourceAvailability &&
                ((selectionType === "branch" &&
                  selectedBranch &&
                  sourceAvailability.branches.includes(selectedBranch)) ||
                  (selectionType === "pr" &&
                    selectedPR &&
                    sourceAvailability.prNumbers.includes(
                      selectedPR.prNumber,
                    ))) && (
                  <button
                    onClick={() => {
                      if (selectionType === "branch") {
                        setBranchTab("source");
                      } else {
                        setPrTab("source");
                      }
                    }}
                    className={`pb-3 text-base font-medium transition-colors relative flex items-center gap-2 ${
                      (selectionType === "branch" ? branchTab : prTab) ===
                      "source"
                        ? "text-orange-500 !font-bold"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <FileCode className="h-3.5 w-3.5" />
                    Source Code
                    {(selectionType === "branch" ? branchTab : prTab) ===
                      "source" && (
                      <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-500" />
                    )}
                  </button>
                )}
              <button
                onClick={() => {
                  if (selectionType === "branch") {
                    setBranchTab("repository-index");
                  } else {
                    setPrTab("repository-index");
                  }
                }}
                className={`pb-3 text-base font-medium transition-colors relative flex items-center gap-2 ${
                  (selectionType === "branch" ? branchTab : prTab) ===
                  "repository-index"
                    ? "text-orange-500 !font-bold"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Database className="h-3.5 w-3.5" />
                Repository Index
                {(selectionType === "branch" ? branchTab : prTab) ===
                  "repository-index" && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-500" />
                )}
              </button>
            </div>
            {selectionType === "pr" && selectedPR && availableVersions.length > 0 && (
              <div className="-mt-4 shrink-0 ml-4">
                <Select
                  value={String(selectedVersion)}
                  onValueChange={handleVersionChange}
                >
                  <SelectTrigger className="w-[190px]" aria-label="Analysis version" disabled={analysisLoading || availableVersions.length === 1}>
                    <SelectValue placeholder="Version" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableVersions.map(
                      (v) => (
                        <SelectItem key={v} value={String(v)}>
                          Version {v}{partialVersions.includes(v) ? " · Partial" : ""}
                        </SelectItem>
                      ),
                    )}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="container mx-auto p-4 lg:p-6">
        {selectionType === "branch" && branchTab === "partial" ? (
          <PartialAnalysesSection
            key={`${currentWorkspace!.slug}/${namespace}/branch/${selectedBranch}`}
            workspaceSlug={currentWorkspace!.slug}
            projectNamespace={namespace!}
            branchName={selectedBranch || undefined}
            refreshKey={jobsRefreshKey}
          />
        ) : selectionType === "branch" && selectedBranch ? (
          <div className="space-y-4">
            {/* Branch Tab Content */}
            {statsLoading ? (
              <div className="text-center py-16">
                <div className="h-10 w-10 rounded-full border-4 border-primary border-t-transparent animate-spin mx-auto mb-4"></div>
                <p className="text-muted-foreground">
                  Loading branch statistics...
                </p>
              </div>
            ) : branchTab === "preview" ? (
              branchStats ? (
                <DetailedProjectStats
                  stats={branchStats}
                  workspaceSlug={currentWorkspace!.slug}
                  projectNamespace={namespace!}
                  branchName={selectedBranch}
                  onSeverityClick={handleSeverityClick}
                  onViewAllIssues={() => setBranchTab("issues")}
                  onViewResolvedIssues={() => {
                    const resolvedFilters = { ...filters, status: "resolved" };
                    setFilters(resolvedFilters);
                    setBranchTab("issues");
                    // Update URL to reflect the resolved filter
                    const newParams = new URLSearchParams(searchParams);
                    newParams.set("status", "resolved");
                    newParams.set("subTab", "issues");
                    setSearchParams(newParams, { replace: true });
                    // Trigger a reload with the new filter since branchIssuesLoaded
                    // may already be true from a previous tab visit
                    if (selectedBranch) {
                      setBranchIssuesPage(1);
                      loadBranchIssues(
                        selectedBranch,
                        1,
                        false,
                        resolvedFilters,
                      );
                    }
                  }}
                  onFileClick={handleFileClick}
                />
              ) : (
                <Alert className="mx-auto">
                  <Info className="h-4 w-4" />
                  <AlertTitle>No statistics available</AlertTitle>
                  <AlertDescription>
                    Statistics for branch "{selectedBranch}" could not be
                    loaded.
                  </AlertDescription>
                </Alert>
              )
            ) : branchTab === "qa-doc" ? (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <FileText className="h-5 w-5" />
                    QA Doc
                  </CardTitle>
                  <CardDescription>
                    Latest generated QA documentation for a pull request
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="text-center py-12 text-muted-foreground">
                    <FileText className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p className="font-medium">Select a pull request</p>
                    <p className="text-sm mt-1">
                      QA Doc is stored per PR. Pick a pull request instead of a
                      branch to see its latest generated QA Doc.
                    </p>
                  </div>
                </CardContent>
              </Card>
            ) : branchTab === "issues" ? (
              <div className="flex gap-6">
                {/* Filter Sidebar - Left */}
                <div className="w-64 shrink-0 hidden lg:block self-start">
                  <IssueFilterPanel
                    filters={filters}
                    onFiltersChange={handleFiltersChange}
                    issueCount={currentIssuesTotalCount}
                  />
                </div>

                {/* Main content */}
                <div className="flex-1 min-w-0">
                  <Card>
                    <CardHeader className="pb-4">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                        <div>
                          <CardTitle className="text-lg">
                            Branch Issues
                          </CardTitle>
                          <CardDescription className="mt-1">
                            {currentIssuesTotalCount} issue
                            {currentIssuesTotalCount !== 1 ? "s" : ""} found
                          </CardDescription>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            navigate(
                              routes.branchIssues(namespace!, selectedBranch),
                            )
                          }
                        >
                          View Full Page
                        </Button>
                      </div>
                    </CardHeader>

                    {/* Bulk Action Bar */}
                    {selectedIssues.size > 0 && (
                      <div className="px-6 py-3 bg-muted/50 border-b flex items-center justify-between gap-4">
                        <div className="flex items-center gap-4">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={handleSelectAll}
                          >
                            {selectedIssues.size ===
                            currentFilteredIssues.length ? (
                              <>
                                <Square className="mr-2 h-4 w-4" />
                                Deselect All
                              </>
                            ) : (
                              <>
                                <CheckSquare className="mr-2 h-4 w-4" />
                                Select All ({currentFilteredIssues.length})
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

                    <CardContent
                      className={selectedIssues.size > 0 ? "pt-4" : ""}
                    >
                      {branchLoading ? (
                        <div className="text-center py-12 text-muted-foreground">
                          <div className="h-8 w-8 rounded-full border-4 border-primary border-t-transparent animate-spin mx-auto mb-4"></div>
                          Loading issues...
                        </div>
                      ) : currentFilteredIssues.length === 0 ? (
                        <div className="text-center py-12 text-muted-foreground">
                          <CheckCircle className="h-12 w-12 mx-auto mb-4 text-success/50" />
                          <p className="font-medium">No issues found</p>
                          <p className="text-sm mt-1">
                            No issues match the current filters
                          </p>
                        </div>
                      ) : (
                        <>
                          <IssuesByFileDisplay
                            issues={currentFilteredIssues}
                            projectNamespace={namespace!}
                            branchName={selectedBranch || undefined}
                            onUpdateIssueStatus={handleUpdateIssueStatus}
                            selectionEnabled={true}
                            selectedIssues={selectedIssues}
                            onSelectionChange={handleSelectionChange}
                            filters={{
                              severity: filters.severity,
                              status: filters.status,
                              category: filters.category,
                            }}
                            activeTab={branchTab}
                          />
                          {/* Load More Button for Pagination */}
                          {branchIssues.length < branchIssuesTotalCount && (
                            <div className="mt-6 text-center">
                              <Button
                                variant="outline"
                                onClick={loadMoreBranchIssues}
                                disabled={branchLoading}
                              >
                                {branchLoading
                                  ? "Loading..."
                                  : `Load More (${branchIssues.length} of ${branchIssuesTotalCount})`}
                              </Button>
                            </div>
                          )}
                        </>
                      )}
                    </CardContent>
                  </Card>
                </div>
              </div>
            ) : branchTab === "activity" ? (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Activity</CardTitle>
                  <CardDescription>
                    Background jobs and analysis history
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <JobsList
                    projectNamespace={namespace || ""}
                    refreshKey={jobsRefreshKey}
                    activeTab={branchTab}
                  />
                </CardContent>
              </Card>
            ) : branchTab === "graph" ? (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <GitCommit className="h-5 w-5" />
                    Git Commit Graph
                  </CardTitle>
                  <CardDescription>
                    Visual representation of the commit DAG with analysis status
                    per commit
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {project?.id ? (
                    <GitGraphViewer
                      projectId={Number(project.id)}
                      workspaceSlug={currentWorkspace?.slug}
                      namespace={namespace}
                      branchName={selectedBranch}
                    />
                  ) : (
                    <div className="text-center py-12 text-muted-foreground">
                      <p>Project not loaded yet.</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            ) : branchTab === "source" ? (
              <Card className="mx-auto">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <FileCode className="h-5 w-5" />
                    Source Code
                  </CardTitle>
                  <CardDescription>
                    Browse the analyzed source code files for this branch
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="text-center py-8">
                    <p className="text-muted-foreground mb-4">
                      View source files captured during analysis. Older branches
                      may not have source files available.
                    </p>
                    <Button
                      onClick={() =>
                        namespace &&
                        selectedBranch &&
                        navigate(
                          routes.branchSourceView(namespace, selectedBranch),
                        )
                      }
                    >
                      <FileCode className="h-4 w-4 mr-2" />
                      Open Source Viewer
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : branchTab === "repository-index" ? (
              <RepositoryIndexExplorer
                workspaceSlug={currentWorkspace!.slug}
                namespace={namespace!}
                initialBranch={selectedBranch}
              />
            ) : null}
          </div>
        ) : selectionType === "pr" && selectedPR ? (
          <div className="space-y-4">
            {analysisError && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Could not load PR #{selectedPR.prNumber}</AlertTitle>
                <AlertDescription className="flex items-center justify-between gap-3">
                  {analysisError}
                  <Button variant="outline" size="sm" onClick={() => loadAnalysisIssuesForPR(selectedPR, selectedVersion || undefined)}>Retry</Button>
                </AlertDescription>
              </Alert>
            )}
            {isPartialAnalysis && !analysisLoading && (
              <Alert className="border-warning/40">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Partial analysis · Version {selectedVersion}</AlertTitle>
                <AlertDescription>
                  This run did not finish. Saved findings and summary remain available in the usual tabs.
                  Results are excluded from project totals and trends, and do not establish a complete quality verdict.
                </AlertDescription>
              </Alert>
            )}
            {/* PR Tab Content */}
            {prTab === "preview" && !analysisError && (
              <Card>
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div>
                      <CardTitle className="text-lg flex items-center gap-2">
                        PR #{selectedPR.prNumber}
                        {isPartialAnalysis && <Badge variant="outline" className="border-warning/50 text-warning">Partial</Badge>}
                        {!isPartialAnalysis && "analysisResult" in selectedPR &&
                          selectedPR.analysisResult && (
                            <AnalysisResultBadge
                              result={
                                selectedPR.analysisResult as AnalysisResultType
                              }
                              size="md"
                            />
                          )}
                        {(() => {
                          // For the latest version or single version, link to PR
                          // For older versions, link to the specific commit
                          const isLatestOrOnlyVersion =
                            selectedVersion === maxVersion || maxVersion <= 1;

                          if (isLatestOrOnlyVersion) {
                            const prUrl = buildPrUrl(
                              project?.vcsProvider,
                              project?.projectVcsWorkspace,
                              getRepoSlug(project),
                              selectedPR.prNumber,
                              project?.vcsBaseUrl,
                            );
                            return prUrl ? (
                              <a
                                href={prUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-muted-foreground hover:text-primary transition-colors"
                                title={`Open PR #${selectedPR.prNumber} in ${project?.vcsProvider?.replace("_", " ")}`}
                              >
                                <ExternalLink className="h-4 w-4" />
                              </a>
                            ) : null;
                          } else {
                            // Older version - link to specific commit
                            const commitUrl = versionCommitHash
                              ? buildCommitUrl(
                                  project?.vcsProvider,
                                  project?.projectVcsWorkspace,
                                  getRepoSlug(project),
                                  versionCommitHash,
                                  project?.vcsBaseUrl,
                                )
                              : null;
                            return commitUrl ? (
                              <a
                                href={commitUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-muted-foreground hover:text-primary transition-colors"
                                title={`View commit ${versionCommitHash?.slice(0, 7)} (version ${selectedVersion}) in ${project?.vcsProvider?.replace("_", " ")}`}
                              >
                                <ExternalLink className="h-4 w-4" />
                              </a>
                            ) : null;
                          }
                        })()}
                      </CardTitle>
                      <CardDescription className="mt-1 flex items-center">
                        <span className="inline-flex items-center gap-2">
                          <GitBranch className="h-3 w-3" />
                          {selectedPR.sourceBranchName || "unknown"} →{" "}
                          {selectedPR.targetBranchName}
                        </span>
                        {/* Show the version's commit hash, not the PR's latest commit hash */}
                        {(versionCommitHash || selectedPR.commitHash) && (
                          <span className="inline-flex items-center gap-1 ml-2">
                            <code className="text-xs bg-muted px-1.5 py-0.5 rounded">
                              {(
                                versionCommitHash || selectedPR.commitHash
                              )?.slice(0, 7)}
                            </code>
                            {selectedVersion < maxVersion && maxVersion > 1 && (
                              <span className="text-xs text-muted-foreground">
                                (v{selectedVersion})
                              </span>
                            )}
                          </span>
                        )}
                      </CardDescription>
                    </div>
                    {/* PR Summary Stats */}
                    <div className="text-right text-sm">
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <AlertCircle className="h-4 w-4" />
                        <span>
                          {
                            analysisIssues.filter(
                              (i) => i.status !== "resolved",
                            ).length
                          }{" "}
                          open issues
                        </span>
                      </div>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  {analysisLoading ? (
                    <div className="text-center py-12 text-muted-foreground">
                      <div className="h-8 w-8 rounded-full border-4 border-primary border-t-transparent animate-spin mx-auto mb-4"></div>
                      Loading analysis...
                    </div>
                  ) : (
                    <div className="space-y-6">
                      {/* Issue counts summary - matching DetailedProjectStats style */}
                      {/* Use analysisIssues for preview counts (unfiltered), exclude resolved from severity counts */}
                      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                        <Card
                          className="border-l-4 border-l-primary cursor-pointer hover:shadow-md transition-all duration-200 hover:border-primary/30"
                          onClick={() => setPrTab("issues")}
                        >
                          <CardContent className="p-4">
                            <div className="flex items-center justify-between">
                              <div>
                                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                                  Open Issues
                                </p>
                                <p className="text-2xl font-bold mt-1">
                                  {
                                    analysisIssues.filter(
                                      (i) => i.status !== "resolved",
                                    ).length
                                  }
                                </p>
                              </div>
                              <div className="p-2 rounded-lg bg-primary/10">
                                <Activity className="h-5 w-5 text-primary" />
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                        <Card
                          className="border-l-4 border-l-destructive/80 cursor-pointer hover:shadow-md transition-all duration-200 hover:border-destructive/30"
                          onClick={() => {
                            setFilters((prev) => ({
                              ...prev,
                              severity: "HIGH",
                              status: "open",
                            }));
                            setPrTab("issues");
                          }}
                        >
                          <CardContent className="p-4">
                            <div className="flex items-center justify-between">
                              <div>
                                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                                  High
                                </p>
                                <p className="text-2xl font-bold mt-1">
                                  {
                                    analysisIssues.filter(
                                      (i) =>
                                        i.severity?.toUpperCase() === "HIGH" &&
                                        i.status !== "resolved",
                                    ).length
                                  }
                                </p>
                              </div>
                              <div className="p-2 rounded-lg bg-destructive/10">
                                <AlertTriangle className="h-5 w-5 text-destructive" />
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                        <Card
                          className="border-l-4 border-l-warning cursor-pointer hover:shadow-md transition-all duration-200 hover:border-warning/30"
                          onClick={() => {
                            setFilters((prev) => ({
                              ...prev,
                              severity: "MEDIUM",
                              status: "open",
                            }));
                            setPrTab("issues");
                          }}
                        >
                          <CardContent className="p-4">
                            <div className="flex items-center justify-between">
                              <div>
                                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                                  Medium
                                </p>
                                <p className="text-2xl font-bold mt-1">
                                  {
                                    analysisIssues.filter(
                                      (i) =>
                                        i.severity?.toUpperCase() ===
                                          "MEDIUM" && i.status !== "resolved",
                                    ).length
                                  }
                                </p>
                              </div>
                              <div className="p-2 rounded-lg bg-warning/10">
                                <AlertCircle className="h-5 w-5 text-warning" />
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                        <Card
                          className="border-l-4 border-l-muted-foreground/30 cursor-pointer hover:shadow-md transition-all duration-200"
                          onClick={() => {
                            setFilters((prev) => ({
                              ...prev,
                              severity: "LOW",
                              status: "open",
                            }));
                            setPrTab("issues");
                          }}
                        >
                          <CardContent className="p-4">
                            <div className="flex items-center justify-between">
                              <div>
                                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                                  Low
                                </p>
                                <p className="text-2xl font-bold mt-1">
                                  {
                                    analysisIssues.filter(
                                      (i) =>
                                        i.severity?.toUpperCase() === "LOW" &&
                                        i.status !== "resolved",
                                    ).length
                                  }
                                </p>
                              </div>
                              <div className="p-2 rounded-lg bg-muted">
                                <Info className="h-5 w-5 text-muted-foreground" />
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                        <Card
                          className="border-l-4 border-l-blue-400/50 cursor-pointer hover:shadow-md transition-all duration-200 hover:border-blue-300/30"
                          onClick={() => {
                            setFilters((prev) => ({
                              ...prev,
                              severity: "INFO",
                              status: "open",
                            }));
                            setPrTab("issues");
                          }}
                        >
                          <CardContent className="p-4">
                            <div className="flex items-center justify-between">
                              <div>
                                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                                  Info
                                </p>
                                <p className="text-2xl font-bold mt-1">
                                  {
                                    analysisIssues.filter(
                                      (i) =>
                                        i.severity?.toUpperCase() === "INFO" &&
                                        i.status !== "resolved",
                                    ).length
                                  }
                                </p>
                              </div>
                              <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/30">
                                <Info className="h-5 w-5 text-blue-500" />
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                        <Card
                          className="border-l-4 border-l-green-500 cursor-pointer hover:shadow-md transition-all duration-200 hover:border-green-400/30"
                          onClick={() => {
                            setFilters((prev) => ({
                              ...prev,
                              status: "resolved",
                              severity: "ALL",
                            }));
                            setPrTab("issues");
                          }}
                        >
                          <CardContent className="p-4">
                            <div className="flex items-center justify-between">
                              <div>
                                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                                  Resolved
                                </p>
                                <p className="text-2xl font-bold mt-1 text-green-600">
                                  {
                                    analysisIssues.filter(
                                      (i) => i.status === "resolved",
                                    ).length
                                  }
                                </p>
                              </div>
                              <div className="p-2 rounded-lg bg-green-100 dark:bg-green-900/30">
                                <CheckCircle2 className="h-5 w-5 text-green-600" />
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      </div>

                      {/* Analysis Summary */}
                      {analysisSummary && (
                        <Card className="bg-muted/30">
                          <CardHeader className="pb-2">
                            <CardTitle className="text-sm font-medium flex items-center gap-2">
                              <FileText className="h-4 w-4" />
                              Analysis Summary
                            </CardTitle>
                          </CardHeader>
                          <CardContent>
                            <MarkdownRenderer content={analysisSummary} />
                          </CardContent>
                        </Card>
                      )}

                      {/* Files affected */}
                      {currentFilteredIssues.length > 0 && (
                        <div>
                          <h4 className="font-medium mb-3">
                            Files with Issues
                          </h4>
                          <div className="space-y-2">
                            {Array.from(
                              new Set(currentFilteredIssues.map((i) => i.file)),
                            )
                              .slice(0, 5)
                              .map((file, i) => {
                                const fileIssues = currentFilteredIssues.filter(
                                  (issue) => issue.file === file,
                                );
                                const highCount = fileIssues.filter(
                                  (i) => i.severity?.toUpperCase() === "HIGH",
                                ).length;
                                const mediumCount = fileIssues.filter(
                                  (i) => i.severity?.toUpperCase() === "MEDIUM",
                                ).length;
                                const lowCount = fileIssues.filter(
                                  (i) => i.severity?.toUpperCase() === "LOW",
                                ).length;
                                return (
                                  <div
                                    key={i}
                                    className="flex items-center justify-between p-3 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors cursor-pointer"
                                    onClick={() => {
                                      setFilters((prev) => ({
                                        ...prev,
                                        filePath: file,
                                      }));
                                      setPrTab("issues");
                                    }}
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                                      <span className="text-sm truncate">
                                        {file}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                      {highCount > 0 && (
                                        <Badge
                                          variant="outline"
                                          className="bg-orange-500/10 text-orange-600 border-orange-500/20"
                                        >
                                          {highCount}
                                        </Badge>
                                      )}
                                      {mediumCount > 0 && (
                                        <Badge
                                          variant="outline"
                                          className="bg-yellow-500/10 text-yellow-600 border-yellow-500/20"
                                        >
                                          {mediumCount}
                                        </Badge>
                                      )}
                                      {lowCount > 0 && (
                                        <Badge
                                          variant="outline"
                                          className="bg-green-500/10 text-green-600 border-green-500/20"
                                        >
                                          {lowCount}
                                        </Badge>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            {Array.from(
                              new Set(currentFilteredIssues.map((i) => i.file)),
                            ).length > 5 && (
                              <Button
                                variant="ghost"
                                className="w-full text-muted-foreground"
                                onClick={() => setPrTab("issues")}
                              >
                                View all{" "}
                                {
                                  Array.from(
                                    new Set(
                                      currentFilteredIssues.map((i) => i.file),
                                    ),
                                  ).length
                                }{" "}
                                files →
                              </Button>
                            )}
                          </div>
                        </div>
                      )}

                      {currentFilteredIssues.length === 0 && analysisIssues.length > 0 && (
                        <div className="text-center py-8">
                          <p className="font-medium">Saved findings are hidden by the current filters</p>
                          <Button variant="outline" size="sm" className="mt-3" onClick={showAllPrIssues}>
                            Show all saved findings
                          </Button>
                        </div>
                      )}

                      {analysisIssues.length === 0 && (
                        <div className="text-center py-8">
                          {isPartialAnalysis ? <AlertTriangle className="h-12 w-12 mx-auto mb-4 text-warning/50" /> : <CheckCircle className="h-12 w-12 mx-auto mb-4 text-green-500/50" />}
                          <p className="font-medium">This review has no saved findings</p>
                          {isPartialAnalysis && (
                            <p className="text-sm text-muted-foreground mt-1">
                              This incomplete run does not establish a clean result.
                            </p>
                          )}
                        </div>
                      )}

                      {selectedPR.description && (
                        <div>
                          <h4 className="font-medium mb-2">Description</h4>
                          <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                            {selectedPR.description}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {prTab === "checks" && currentWorkspace && namespace && (
              <ReviewChecksPanel key={`${currentWorkspace.slug}/${namespace}/${selectedPR.prNumber}/${selectedVersion}`}
                workspace={currentWorkspace.slug} project={namespace} prNumber={selectedPR.prNumber}
                version={selectedVersion} checkId={searchParams.get("reviewCheckId")} canReview={canReview()} />
            )}

            {prTab === "qa-doc" && (
              <QaDocPanel
                workspaceSlug={currentWorkspace?.slug}
                projectNamespace={namespace}
                projectName={project.name}
                prNumber={selectedPR.prNumber}
                prTitle={selectedPR.title}
                sourceBranch={selectedPR.sourceBranchName}
                targetBranch={selectedPR.targetBranchName}
                qaDoc={qaDoc}
                loading={qaDocLoading}
                error={qaDocError}
                initialTab={readQaDocTab(searchParams.get("qaTab"))}
              />
            )}

            {prTab === "issues" && (
              <div className="flex gap-6">
                {/* Filter Sidebar - Left */}
                <div className="w-64 shrink-0 hidden lg:block self-start">
                  <IssueFilterPanel
                    filters={filters}
                    onFiltersChange={handleFiltersChange}
                    issueCount={currentIssuesTotalCount}
                  />
                </div>

                {/* Main content */}
                <div className="flex-1 min-w-0">
                  <Card>
                    <CardHeader className="pb-4">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                        <div>
                          <CardTitle className="text-lg">
                            Analysis Issues
                          </CardTitle>
                          <CardDescription className="mt-1">
                            {analysisLoading ? "Loading findings…" : `Showing ${currentIssuesTotalCount} of ${analysisIssues.length} saved findings`}
                          </CardDescription>
                        </div>
                      </div>
                    </CardHeader>

                    {/* Bulk Action Bar */}
                    {selectedIssues.size > 0 && (
                      <div className="px-6 py-3 bg-muted/50 border-b flex items-center justify-between gap-4">
                        <div className="flex items-center gap-4">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={handleSelectAll}
                          >
                            {selectedIssues.size ===
                            currentFilteredIssues.length ? (
                              <>
                                <Square className="mr-2 h-4 w-4" />
                                Deselect All
                              </>
                            ) : (
                              <>
                                <CheckSquare className="mr-2 h-4 w-4" />
                                Select All ({currentFilteredIssues.length})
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

                    <CardContent
                      className={selectedIssues.size > 0 ? "pt-4" : ""}
                    >
                      {analysisLoading ? (
                        <div className="text-center py-12 text-muted-foreground">
                          <div className="h-8 w-8 rounded-full border-4 border-primary border-t-transparent animate-spin mx-auto mb-4"></div>
                          Loading analysis...
                        </div>
                      ) : analysisError ? null : currentFilteredIssues.length === 0 ? (
                        <div className="text-center py-12 text-muted-foreground">
                          {isPartialAnalysis ? <AlertTriangle className="h-12 w-12 mx-auto mb-4 text-warning/50" /> : <CheckCircle className="h-12 w-12 mx-auto mb-4 text-success/50" />}
                          <p className="font-medium">
                            {analysisIssues.length > 0 ? "Saved findings are hidden by the current filters" : "This review has no saved findings"}
                          </p>
                          {analysisIssues.length > 0 && (
                            <Button variant="outline" size="sm" className="mt-3" onClick={showAllPrIssues}>
                              Show all saved findings
                            </Button>
                          )}
                        </div>
                      ) : (
                        <IssuesByFileDisplay
                          issues={currentFilteredIssues}
                          projectNamespace={namespace!}
                          prNumber={selectedPR?.prNumber}
                          prVersion={selectedVersion}
                          onUpdateIssueStatus={handleUpdateIssueStatus}
                          selectionEnabled={true}
                          selectedIssues={selectedIssues}
                          onSelectionChange={handleSelectionChange}
                          filters={{
                            severity: filters.severity,
                            status: filters.status,
                            category: filters.category,
                          }}
                          activeTab={prTab}
                        />
                      )}
                    </CardContent>
                  </Card>
                </div>
              </div>
            )}

            {prTab === "activity" && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Activity</CardTitle>
                  <CardDescription>
                    Background jobs and analysis history
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <JobsList
                    projectNamespace={namespace || ""}
                    refreshKey={jobsRefreshKey}
                    activeTab={prTab}
                  />
                </CardContent>
              </Card>
            )}

            {prTab === "graph" && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <GitCommit className="h-5 w-5" />
                    Git Commit Graph
                  </CardTitle>
                  <CardDescription>
                    Visual representation of the commit DAG with analysis status
                    per commit
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {project?.id ? (
                    <GitGraphViewer
                      projectId={Number(project.id)}
                      workspaceSlug={currentWorkspace?.slug}
                      namespace={namespace}
                      branchName={selectedPR?.sourceBranchName}
                    />
                  ) : (
                    <div className="text-center py-12 text-muted-foreground">
                      <p>Project not loaded yet.</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {prTab === "source" && (
              <Card className="mx-auto">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <FileCode className="h-5 w-5" />
                    Source Code
                  </CardTitle>
                  <CardDescription>
                    Browse the accumulated source code for this pull request
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="text-center py-8">
                    <p className="text-muted-foreground mb-4">
                      View source files captured across analysis iterations.
                      Older pull requests may not have source files available.
                    </p>
                    <Button
                      onClick={() =>
                        namespace &&
                        selectedPR?.prNumber &&
                        navigate(
                          routes.prSourceView(namespace, selectedPR.prNumber),
                        )
                      }
                    >
                      <FileCode className="h-4 w-4 mr-2" />
                      Open Source Viewer
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {prTab === "repository-index" && (
              <RepositoryIndexExplorer
                workspaceSlug={currentWorkspace!.slug}
                namespace={namespace!}
                initialBranch={
                  selectedPR.targetBranchName
                }
              />
            )}
          </div>
        ) : (
          /* No branch or PR selected - show content based on active tab */
          <div className="space-y-4">
            {(selectionType === "branch" ? branchTab : prTab) === "preview" && (
              <Alert className="mx-auto border-primary/30 bg-primary/5">
                <Info className="h-4 w-4" />
                <AlertTitle>
                  {branchOptions.isSuccess && prOptions.isSuccess && branches.length === 0 && pullRequests.length === 0
                    ? "Preview will be available after the first branch analysis"
                    : "Select an analysis target"}
                </AlertTitle>
                <AlertDescription>
                  {branchOptions.isSuccess && prOptions.isSuccess && branches.length === 0 && pullRequests.length === 0
                    ? "This project has not produced branch statistics yet. Run or wait for the first branch analysis; CodeCrow will then select that branch automatically and show its issue summary here."
                    : "Select a branch or pull request to view its analysis results."}
                </AlertDescription>
              </Alert>
            )}
            {(selectionType === "branch" ? branchTab : prTab) ===
              "qa-doc" && (
              <Alert className="mx-auto">
                <Info className="h-4 w-4" />
                <AlertTitle>No QA Doc</AlertTitle>
                <AlertDescription>
                  QA Doc is stored per PR. Select a pull request to see its
                  latest generated QA Doc.
                </AlertDescription>
              </Alert>
            )}
            {(selectionType === "branch" ? branchTab : prTab) === "issues" && (
              <Alert className="mx-auto">
                <Info className="h-4 w-4" />
                <AlertTitle>No selection</AlertTitle>
                <AlertDescription>
                  Please select a branch or pull request to view issues.
                </AlertDescription>
              </Alert>
            )}
            {(selectionType === "branch" ? branchTab : prTab) ===
              "activity" && (
              <Card className="mx-auto">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Activity className="h-5 w-5" />
                    Activity
                  </CardTitle>
                  <CardDescription>
                    Background jobs and analysis history
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <JobsList
                    projectNamespace={namespace || ""}
                    refreshKey={jobsRefreshKey}
                    activeTab="activity"
                  />
                </CardContent>
              </Card>
            )}
            {(selectionType === "branch" ? branchTab : prTab) === "graph" && (
              <Card className="mx-auto">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <GitCommit className="h-5 w-5" />
                    Git Commit Graph
                  </CardTitle>
                  <CardDescription>
                    Visual representation of the commit DAG with analysis status
                    per commit
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {project?.id ? (
                    <GitGraphViewer
                      projectId={Number(project.id)}
                      workspaceSlug={currentWorkspace?.slug}
                      namespace={namespace}
                      branchName={
                        selectionType === "pr"
                          ? selectedPR?.sourceBranchName
                          : selectedBranch
                      }
                    />
                  ) : (
                    <Alert>
                      <Info className="h-4 w-4" />
                      <AlertTitle>No project</AlertTitle>
                      <AlertDescription>
                        Please select a project to view the git commit graph.
                      </AlertDescription>
                    </Alert>
                  )}
                </CardContent>
              </Card>
            )}
            {(selectionType === "branch" ? branchTab : prTab) === "source" && (
              <Alert className="mx-auto">
                <Info className="h-4 w-4" />
                <AlertTitle>No selection</AlertTitle>
                <AlertDescription>
                  Please select a branch or pull request to view source code.
                </AlertDescription>
              </Alert>
            )}
            {(selectionType === "branch" ? branchTab : prTab) ===
              "repository-index" && (
              <RepositoryIndexExplorer
                workspaceSlug={currentWorkspace!.slug}
                namespace={namespace!}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
