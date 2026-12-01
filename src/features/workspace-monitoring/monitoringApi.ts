import { useQuery } from "@tanstack/react-query";
import { ApiService } from "@/api_service/api";
import type { JobListResponse, JobStatus } from "@/api_service/job/jobApi";
import { workspaceService } from "@/api_service/workspace/workspaceService";

export function useMonitoringAccess(workspaceSlug: string) {
  return useQuery({
    queryKey: ["workspace-monitoring", workspaceSlug, "access"],
    enabled: Boolean(workspaceSlug),
    retry: false,
    queryFn: async () => {
      const { role } = await workspaceService.getUserRole(workspaceSlug);
      return role === "OWNER" || role === "ADMIN" || role === "MEMBER";
    },
  });
}

class MonitoringApi extends ApiService {
  list(workspaceSlug: string, page: number, status: string, type: string, signal: AbortSignal) {
    const params = new URLSearchParams({ page: String(page), includeSkipped: "true" });
    if (status) params.set("status", status);
    if (type) params.set("type", type);
    return this.request<JobListResponse>(
      `/${encodeURIComponent(workspaceSlug)}/jobs?${params}`, { signal, cache: "no-store" }, true,
    );
  }

  stats(workspaceSlug: string, signal: AbortSignal) {
    return this.request<Partial<Record<JobStatus, number>>>(
      `/${encodeURIComponent(workspaceSlug)}/jobs/stats`, { signal, cache: "no-store" }, true,
    );
  }
}

export const monitoringApi = new MonitoringApi();
