import { API_CONFIG } from "@/config/api";
import { ApiService } from "@/api_service/api.ts";

export type AIProviderKey =
  | "OPENAI"
  | "OPENROUTER"
  | "ANTHROPIC"
  | "GOOGLE"
  | "GOOGLE_VERTEX"
  | "OPENAI_COMPATIBLE";

export interface CreateAIConnectionRequest {
  name?: string;
  providerKey: AIProviderKey;
  aiModel: string;
  apiKey: string;
  baseUrl?: string;
  customParameters?: string;
}

export interface UpdateAiConnectionRequest {
  name?: string;
  providerKey?: AIProviderKey;
  aiModel?: string;
  apiKey?: string;
  baseUrl?: string;
  customParameters?: string;
}

export interface AIConnectionDTO {
  id: number;
  name: string | null;
  providerKey: AIProviderKey;
  aiModel: string;
  baseUrl: string | null;
  customParameters: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AIConnectionTestResponse {
  success: boolean;
  message: string;
  statusCode: number;
  latencyMs: number;
}

export interface BindAiConnectionRequest {
  aiConnectionId: number;
}

export type ReasoningOverrides = Record<string, string>;
export type ReasoningScope = { projectId: number } | { connectionId: number } | undefined;
export interface ReasoningSettings {
  profile: { source: string; levels: string[]; defaults: ReasoningOverrides };
  overrides: ReasoningOverrides;
  inherited: ReasoningOverrides;
  effective: ReasoningOverrides;
}

class AIConnectionService extends ApiService {
  reasoningSettings(workspaceSlug: string, scope: ReasoningScope, overrides?: ReasoningOverrides) {
    const query = scope ? "?" + new URLSearchParams(
      Object.entries(scope).map(([key, value]) => [key, String(value)]),
    ) : "";
    return this.request<ReasoningSettings>(
      `/${workspaceSlug}/ai/reasoning${query}`,
      overrides ? { method: "PUT", body: JSON.stringify(overrides) } : {},
    );
  }

  async createConnection(
    workspaceSlug: string,
    data: CreateAIConnectionRequest,
  ): Promise<AIConnectionDTO> {
    return this.request<AIConnectionDTO>(`/${workspaceSlug}/ai/create`, {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async listWorkspaceConnections(
    workspaceSlug: string,
  ): Promise<AIConnectionDTO[]> {
    return this.request<AIConnectionDTO[]>(`/${workspaceSlug}/ai/list`, {});
  }

  async updateConnection(
    workspaceSlug: string,
    connectionId: number,
    data: UpdateAiConnectionRequest,
  ): Promise<AIConnectionDTO> {
    return this.request<AIConnectionDTO>(
      `/${workspaceSlug}/ai/${connectionId}`,
      {
        method: "PATCH",
        body: JSON.stringify(data),
      },
    );
  }

  async deleteConnection(
    workspaceSlug: string,
    connectionId: number,
  ): Promise<void> {
    await this.request<void>(
      `/${workspaceSlug}/ai/connections/${connectionId}`,
      {
        method: "DELETE",
      },
    );
  }

  async testConnection(
    workspaceSlug: string,
    connectionId: number,
  ): Promise<AIConnectionTestResponse> {
    return this.request<AIConnectionTestResponse>(
      `/${workspaceSlug}/ai/connections/${connectionId}/test`,
      {
        method: "POST",
      },
    );
  }
}

export const aiConnectionService = new AIConnectionService();
