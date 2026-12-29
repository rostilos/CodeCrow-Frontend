import { ReasoningEditor } from "@/components/ReasoningEditor";
import { PageHeader } from "@/components/ui/page-header";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { OpenRouterProviderSelector } from "@/components/OpenRouterProviderSelector";
import { FEATURES } from "@/config/features";
import { CloudModelSettings } from "@/components/CloudModelSettings";
import { useState, useEffect } from "react";
import {
  Plus,
  Settings,
  Brain,
  Trash2,
  Edit,
  CheckCircle,
  Info,
  AlertTriangle,
  Loader2,
  Search,
} from "lucide-react";
import { ModelSelector } from "@/components/ModelSelector";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ProviderIcon, providerInfo } from "@/components/ProviderIcon";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import { useWorkspace } from "@/context/WorkspaceContext";
import { usePermissions } from "@/hooks/usePermissions";
import {
  aiConnectionService,
  AIConnectionDTO,
  AIProviderKey,
  CreateAIConnectionRequest,
} from "@/api_service/ai/aiConnectionService";

const providerUsesMetadata = (provider: AIProviderKey) =>
  provider === "OPENAI_COMPATIBLE" || provider === "GOOGLE_VERTEX";

const providerSupportsCustomParameters = (provider: AIProviderKey) => provider === "OPENAI_COMPATIBLE";

const getProviderMetadataLabel = (provider: AIProviderKey) =>
  provider === "GOOGLE_VERTEX" ? "Vertex Project / Location" : "Endpoint Base URL";

const getProviderMetadataPlaceholder = (provider: AIProviderKey) =>
  provider === "GOOGLE_VERTEX" ? "my-gcp-project/global" : "https://my-model.example.com";

const getCredentialLabel = (provider: AIProviderKey) =>
  provider === "GOOGLE_VERTEX" ? "Google Credential" : "API Key";

const getCredentialPlaceholder = (provider: AIProviderKey) =>
  provider === "GOOGLE_VERTEX" ? "Vertex API key, ADC, or service-account JSON" : "Enter your API key";

const normalizeCustomParameters = (provider: AIProviderKey, value?: string | null) => {
  if (provider === "OPENROUTER") return value || "";
  if (!providerSupportsCustomParameters(provider)) {
    return undefined;
  }

  const trimmed = value?.trim();
  if (!trimmed) {
    return undefined;
  }

  const parsed = JSON.parse(trimmed);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Custom parameters must be a JSON object");
  }

  return JSON.stringify(parsed);
};

export default function AISettings() {
  const { currentWorkspace } = useWorkspace();
  const { canManageWorkspace } = usePermissions();
  const { toast } = useToast();
  const [connections, setConnections] = useState<AIConnectionDTO[]>([]);
  const [connectionSearchQuery, setConnectionSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(false);
  const [testingConnectionIds, setTestingConnectionIds] = useState<Set<number>>(() => new Set());
  const [editingConnection, setEditingConnection] = useState<
    (AIConnectionDTO & { apiKey?: string }) | null
  >(null);
  const [newConnection, setNewConnection] = useState<CreateAIConnectionRequest>({
    name: "",
    providerKey: "OPENROUTER",
    aiModel: "",
    apiKey: "",
  });

  const normalizedConnectionSearch = connectionSearchQuery.trim().toLowerCase();
  const filteredConnections = connections.filter((connection) => {
    if (!normalizedConnectionSearch) return true;
    return [connection.name, connection.providerKey, providerInfo[connection.providerKey]?.name, connection.aiModel, connection.baseUrl].some(
      (value) => value?.toLowerCase().includes(normalizedConnectionSearch),
    );
  });

  const loadConnections = async () => {
    if (!currentWorkspace) return;

    try {
      setLoading(true);
      const connectionsList = await aiConnectionService.listWorkspaceConnections(currentWorkspace.slug);
      setConnections(connectionsList || []);
    } catch (error: any) {
      toast({
        title: "Failed to load AI connections",
        description: error.message || "Could not retrieve AI connections",
        variant: "destructive",
      });
      console.error("Failed to fetch AI connections:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConnections();
  }, [currentWorkspace]);

  const handleCreateConnection = async () => {
    if (!newConnection.apiKey.trim()) {
      toast({
        title: "Validation Error",
        description: "API key is required",
        variant: "destructive",
      });
      return;
    }

    if (newConnection.providerKey === "OPENAI_COMPATIBLE" && !newConnection.baseUrl?.trim()) {
      toast({
        title: "Validation Error",
        description: "Endpoint Base URL is required for OpenAI-Compatible provider",
        variant: "destructive",
      });
      return;
    }

    let customParameters: string | undefined;
    try {
      customParameters = normalizeCustomParameters(
        newConnection.providerKey,
        newConnection.customParameters,
      );
    } catch (error: any) {
      toast({
        title: "Validation Error",
        description: error.message || "Custom parameters must be a valid JSON object",
        variant: "destructive",
      });
      return;
    }

    try {
      setCreating(true);
      const payload: CreateAIConnectionRequest = {
        ...newConnection,
        baseUrl: providerUsesMetadata(newConnection.providerKey)
          ? newConnection.baseUrl?.trim() || undefined
          : undefined,
        customParameters,
      };
      await aiConnectionService.createConnection(currentWorkspace!.slug, payload);
      toast({
        title: "Success",
        description: "AI connection created successfully",
      });
      setShowCreateDialog(false);
      setNewConnection({
        name: "",
        providerKey: "OPENROUTER",
        aiModel: "",
        apiKey: "",
        baseUrl: "",
        customParameters: "",
      });
      await loadConnections();
    } catch (error: any) {
      toast({
        title: "Failed to create AI connection",
        description: error.message || "Could not create AI connection",
        variant: "destructive",
      });
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteConnection = async (connectionId: number) => {
    try {
      await aiConnectionService.deleteConnection(currentWorkspace!.slug, connectionId);
      toast({
        title: "Success",
        description: "AI connection deleted successfully",
      });
      setConnections((prev) => prev.filter((c) => c.id !== connectionId));
    } catch (error: any) {
      toast({
        title: "Failed to delete AI connection",
        description: error.message || "Could not delete AI connection",
        variant: "destructive",
      });
    }
  };

  const handleTestConnection = async (connection: AIConnectionDTO) => {
    if (!currentWorkspace) return;

    setTestingConnectionIds((prev) => new Set(prev).add(connection.id));
    try {
      const result = await aiConnectionService.testConnection(currentWorkspace.slug, connection.id);

      toast({
        title: result.success ? "Connection test succeeded" : "Connection test failed",
        description: `${result.message}${result.latencyMs ? ` (${result.latencyMs}ms)` : ""}`,
        variant: result.success ? "default" : "destructive",
      });
    } catch (error: any) {
      toast({
        title: "Connection test failed",
        description: error.message || "Could not test AI connection",
        variant: "destructive",
      });
    } finally {
      setTestingConnectionIds((prev) => {
        const next = new Set(prev);
        next.delete(connection.id);
        return next;
      });
    }
  };

  const handleEditConnection = (connection: AIConnectionDTO) => {
    setEditingConnection({ ...connection, apiKey: "" });
    setShowEditDialog(true);
  };

  const handleUpdateConnection = async () => {
    if (!editingConnection || !editingConnection.aiModel.trim()) {
      toast({
        title: "Validation Error",
        description: "AI model is required",
        variant: "destructive",
      });
      return;
    }

    let customParameters: string | undefined;
    try {
      customParameters = normalizeCustomParameters(
        editingConnection.providerKey,
        editingConnection.customParameters,
      );
    } catch (error: any) {
      toast({
        title: "Validation Error",
        description: error.message || "Custom parameters must be a valid JSON object",
        variant: "destructive",
      });
      return;
    }

    try {
      setEditing(true);
      await aiConnectionService.updateConnection(currentWorkspace!.slug, editingConnection.id, {
        name: editingConnection.name || undefined,
        providerKey: editingConnection.providerKey,
        aiModel: editingConnection.aiModel,
        apiKey: editingConnection.apiKey || undefined,
        baseUrl: providerUsesMetadata(editingConnection.providerKey)
          ? editingConnection.baseUrl?.trim() || undefined
          : undefined,
        customParameters,
      });
      toast({
        title: "Success",
        description: "AI connection updated successfully",
      });
      setShowEditDialog(false);
      setEditingConnection(null);
      await loadConnections();
    } catch (error: any) {
      toast({
        title: "Failed to update AI connection",
        description: error.message || "Could not update AI connection",
        variant: "destructive",
      });
    } finally {
      setEditing(false);
    }
  };

  if (loading) {
    return <PageSkeleton />;
  }

  return (
    <div className="app-page">
      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <PageHeader
          title="AI Connection Settings"
          description="Manage your AI providers and models for code review"
          actions={
            canManageWorkspace() && (
              <div className="flex flex-wrap items-center gap-2">
                {currentWorkspace && <ReasoningEditor key={currentWorkspace.slug} workspace={currentWorkspace.slug} />}
                <DialogTrigger asChild>
                  <Button>
                    <Plus />
                    {FEATURES.BILLING ? "Add your own API key" : "Add AI Connection"}
                  </Button>
                </DialogTrigger>
              </div>
            )
          }
        />
        <DialogContent className="max-w-7xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {FEATURES.BILLING ? "Connect your own API key" : "Create AI Connection"}
            </DialogTitle>
            <DialogDescription>Add a new AI provider connection to your workspace</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {/* Model Recommendations Alert */}
            <div className="flex justify-between gap-x-4">
              <Alert>
                <Info className="h-4 w-4 mb-2" />
                <AlertTitle className="mb-2 font-bold text-sm">Model Recommendations</AlertTitle>
                <AlertDescription className="space-y-2 text-xs">
                  <p>
                    For reliable code review, use <strong>mid-tier or higher models</strong> with at
                    least <strong>200k context window</strong>.
                  </p>
                  <p>
                    <strong>Recommended models:</strong>
                  </p>
                  <ul className="list-disc list-inside space-y-1">
                    <li>
                      <code>google/gemini-2.5-flash</code> - 1M context, fast and reliable
                    </li>
                    <li>
                      <code>openai/gpt-5.1-codex-mini</code> - 400k context, good for code
                    </li>
                    <li>
                      <code>x-ai/grok-4-fast</code> - 2M context, balanced
                    </li>
                  </ul>
                </AlertDescription>
              </Alert>

              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle className="mb-2 font-bold text-sm">Low-Tier Models Warning</AlertTitle>
                <AlertDescription className="text-xs">
                  Free-tier or low-parameter models (&lt;70B params) often produce{" "}
                  <strong>incomplete, inconsistent, or incorrect</strong> analysis results, especially
                  for large PRs. They may also struggle with complex code patterns and multi-file
                  changes.
                  <p>
                    You also need a model that supports tools, otherwise many functions will not work.
                  </p>
                </AlertDescription>
              </Alert>
            </div>

            <div>
              <Label htmlFor="name">Connection Name</Label>
              <Input
                id="name"
                autoComplete="off"
                value={newConnection.name || ""}
                onChange={(e) =>
                  setNewConnection({
                    ...newConnection,
                    name: e.target.value,
                  })
                }
                placeholder="e.g., Production GPT-4, Development Claude"
              />
              <p className="text-sm text-muted-foreground mt-1">
                Give this connection a recognizable name
              </p>
            </div>
            <div>
              <Label htmlFor="provider">AI Provider</Label>
              <Select
                value={newConnection.providerKey}
                onValueChange={(value) => {
                  const provider = value as AIProviderKey;
                  setNewConnection({
                    ...newConnection,
                    providerKey: provider,
                    customParameters: "",
                  });
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="OPENAI">OpenAI</SelectItem>
                  <SelectItem value="ANTHROPIC">Anthropic</SelectItem>
                  <SelectItem value="GOOGLE">Google AI</SelectItem>
                  <SelectItem value="GOOGLE_VERTEX">Google Vertex AI</SelectItem>
                  <SelectItem value="OPENROUTER">OpenRouter</SelectItem>
                  <SelectItem value="OPENAI_COMPATIBLE">OpenAI-Compatible (Custom Endpoint)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {providerUsesMetadata(newConnection.providerKey) && (
              <div>
                <Label htmlFor="baseUrl">{getProviderMetadataLabel(newConnection.providerKey)}</Label>
                <Input
                  id="baseUrl"
                  autoComplete="off"
                  value={newConnection.baseUrl || ""}
                  onChange={(e) =>
                    setNewConnection({
                      ...newConnection,
                      baseUrl: e.target.value,
                    })
                  }
                  placeholder={getProviderMetadataPlaceholder(newConnection.providerKey)}
                />
                <p className="text-xs text-muted-foreground mt-1">
                  {newConnection.providerKey === "GOOGLE_VERTEX"
                    ? "Optional for Vertex API-key express mode or service-account JSON with project_id. Use project/location for ADC or regional Vertex calls."
                    : "The base URL of your OpenAI-compatible API endpoint (e.g. vLLM, Ollama, Cloudflare Workers AI). HTTPS is required for non-private endpoints."}
                </p>
              </div>
            )}
            {providerSupportsCustomParameters(newConnection.providerKey) && (
              <div>
                <Label htmlFor="customParameters">Custom Parameters JSON</Label>
                <Textarea
                  id="customParameters"
                  autoComplete="off"
                  value={newConnection.customParameters || ""}
                  onChange={(e) =>
                    setNewConnection({
                      ...newConnection,
                      customParameters: e.target.value,
                    })
                  }
                  placeholder='{"top_p":0.9,"extra_body":{"reasoning":{"effort":"low"}}}'
                  className="min-h-28 font-mono text-xs"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Optional JSON object for provider-specific OpenAI-compatible request parameters.
                  Supports direct keys plus model_kwargs, extra_body, default_headers, and
                  constructor_kwargs.
                </p>
              </div>
            )}
            <div>
              <Label htmlFor="model">AI Model</Label>
              <ModelSelector
                value={newConnection.aiModel}
                onValueChange={(value) =>
                  setNewConnection({
                    ...newConnection,
                    aiModel: value,
                    customParameters:
                      newConnection.providerKey === "OPENROUTER" ? "" : newConnection.customParameters,
                  })
                }
                provider={newConnection.providerKey}
                placeholder="Select a model..."
                allowCustom={true}
                baseUrl={newConnection.baseUrl}
                apiKey={newConnection.apiKey}
              />
            </div>
            {newConnection.providerKey === "OPENROUTER" && (
              <OpenRouterProviderSelector
                model={newConnection.aiModel}
                value={newConnection.customParameters}
                onChange={(customParameters) => setNewConnection({ ...newConnection, customParameters })}
              />
            )}
            <div>
              <Label htmlFor="apiKey">{getCredentialLabel(newConnection.providerKey)}</Label>
              <PasswordInput
                id="apiKey"
                autoComplete="off"
                value={newConnection.apiKey}
                onChange={(e) =>
                  setNewConnection({
                    ...newConnection,
                    apiKey: e.target.value,
                  })
                }
                placeholder={getCredentialPlaceholder(newConnection.providerKey)}
              />
            </div>
            <div className="flex space-x-2">
              <Button variant="outline" onClick={() => setShowCreateDialog(false)} className="flex-1">
                Cancel
              </Button>
              <Button onClick={handleCreateConnection} disabled={creating} className="flex-1">
                {creating ? "Creating..." : "Create Connection"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent className="max-w-7xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit AI Connection</DialogTitle>
            <DialogDescription>Update your AI provider connection settings</DialogDescription>
          </DialogHeader>
          {editingConnection && (
            <div className="space-y-4">
              <div>
                <Label htmlFor="edit-name">Connection Name</Label>
                <Input
                  id="edit-name"
                  autoComplete="off"
                  value={editingConnection.name || ""}
                  onChange={(e) =>
                    setEditingConnection({
                      ...editingConnection,
                      name: e.target.value,
                    })
                  }
                  placeholder="e.g., Production GPT-4, Development Claude"
                />
              </div>
              <div>
                <Label htmlFor="edit-provider">AI Provider</Label>
                <Select
                  value={editingConnection.providerKey}
                  onValueChange={(value) => {
                    const provider = value as AIProviderKey;
                    setEditingConnection({
                      ...editingConnection,
                      providerKey: provider,
                      customParameters: "",
                    });
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="OPENAI">OpenAI</SelectItem>
                    <SelectItem value="ANTHROPIC">Anthropic</SelectItem>
                    <SelectItem value="GOOGLE">Google AI</SelectItem>
                    <SelectItem value="GOOGLE_VERTEX">Google Vertex AI</SelectItem>
                    <SelectItem value="OPENROUTER">OpenRouter</SelectItem>
                    <SelectItem value="OPENAI_COMPATIBLE">
                      OpenAI-Compatible (Custom Endpoint)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {providerUsesMetadata(editingConnection.providerKey) && (
                <div>
                  <Label htmlFor="edit-baseUrl">
                    {getProviderMetadataLabel(editingConnection.providerKey)}
                  </Label>
                  <Input
                    id="edit-baseUrl"
                    autoComplete="off"
                    value={(editingConnection as any).baseUrl || ""}
                    onChange={(e) =>
                      setEditingConnection({
                        ...editingConnection,
                        baseUrl: e.target.value,
                      } as any)
                    }
                    placeholder={getProviderMetadataPlaceholder(editingConnection.providerKey)}
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    {editingConnection.providerKey === "GOOGLE_VERTEX"
                      ? "Optional for Vertex API-key express mode or service-account JSON with project_id. Use project/location for ADC or regional Vertex calls."
                      : "The base URL of your OpenAI-compatible API endpoint. HTTPS is required for non-private endpoints."}
                  </p>
                </div>
              )}
              {providerSupportsCustomParameters(editingConnection.providerKey) && (
                <div>
                  <Label htmlFor="edit-customParameters">Custom Parameters JSON</Label>
                  <Textarea
                    id="edit-customParameters"
                    autoComplete="off"
                    value={editingConnection.customParameters || ""}
                    onChange={(e) =>
                      setEditingConnection({
                        ...editingConnection,
                        customParameters: e.target.value,
                      })
                    }
                    placeholder='{"top_p":0.9,"extra_body":{"reasoning":{"effort":"low"}}}'
                    className="min-h-28 font-mono text-xs"
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    Optional JSON object for provider-specific OpenAI-compatible request parameters.
                    Supports direct keys plus model_kwargs, extra_body, default_headers, and
                    constructor_kwargs.
                  </p>
                </div>
              )}
              <div>
                <Label htmlFor="edit-model">AI Model</Label>
                <ModelSelector
                  value={editingConnection.aiModel}
                  onValueChange={(value) =>
                    setEditingConnection({
                      ...editingConnection,
                      aiModel: value,
                      customParameters:
                        editingConnection.providerKey === "OPENROUTER"
                          ? ""
                          : editingConnection.customParameters,
                    })
                  }
                  provider={editingConnection.providerKey}
                  placeholder="Select a model..."
                  allowCustom={true}
                  baseUrl={(editingConnection as any).baseUrl}
                  apiKey={editingConnection.apiKey}
                />
              </div>
              {editingConnection.providerKey === "OPENROUTER" && (
                <OpenRouterProviderSelector
                  model={editingConnection.aiModel}
                  value={editingConnection.customParameters}
                  onChange={(customParameters) =>
                    setEditingConnection({ ...editingConnection, customParameters })
                  }
                />
              )}
              <div>
                <Label htmlFor="edit-apiKey">
                  {getCredentialLabel(editingConnection.providerKey)} (leave empty to keep current)
                </Label>
                <PasswordInput
                  id="edit-apiKey"
                  autoComplete="off"
                  value={editingConnection.apiKey || ""}
                  onChange={(e) =>
                    setEditingConnection({
                      ...editingConnection,
                      apiKey: e.target.value,
                    })
                  }
                  placeholder={getCredentialPlaceholder(editingConnection.providerKey)}
                />
              </div>
              <div className="flex space-x-2">
                <Button variant="outline" onClick={() => setShowEditDialog(false)} className="flex-1">
                  Cancel
                </Button>
                <Button onClick={handleUpdateConnection} disabled={editing} className="flex-1">
                  {editing ? "Updating..." : "Update Connection"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {FEATURES.BILLING && currentWorkspace && (
        <CloudModelSettings key={currentWorkspace.slug} slug={currentWorkspace.slug} />
      )}
      {FEATURES.BILLING && (
        <div>
          <h2 className="text-xl font-semibold">Your API-key connections</h2>
          <p className="mt-1 text-muted-foreground">
            Your provider bills you directly for calls made with your key. Select managed models above.
          </p>
        </div>
      )}
      <div className="space-y-6">
        <div className="space-y-6">
          {connections.length > 0 && (
            <div className="app-toolbar">
              <div className="relative w-full sm:max-w-md">
                <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="search"
                  aria-label="Search AI connections"
                  placeholder="Search by name, provider, or model..."
                  value={connectionSearchQuery}
                  onChange={(event) => setConnectionSearchQuery(event.target.value)}
                  className="h-11 pl-10"
                />
              </div>
              <p className="whitespace-nowrap text-sm font-medium text-muted-foreground">
                {normalizedConnectionSearch
                  ? `${filteredConnections.length} of ${connections.length} connections`
                  : `${connections.length} connection${connections.length === 1 ? "" : "s"}`}
              </p>
            </div>
          )}

          {connections.length === 0 ? (
            <Card>
              <CardContent className="p-12 text-center">
                <Brain className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
                <h3 className="text-xl font-semibold mb-2">
                  {FEATURES.BILLING ? "No API-key connections" : "No AI Connections"}
                </h3>
                <p className="text-muted-foreground mb-6">
                  {FEATURES.BILLING
                    ? "Using platform models? You do not need an API key. Add a connection here only if you want to use your own provider account."
                    : "Get started by creating your first AI connection to enable code analysis and review features."}
                </p>
                {canManageWorkspace() && (
                  <Button
                    onClick={() => setShowCreateDialog(true)}
                    className="mx-auto flex items-center space-x-2"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{FEATURES.BILLING ? "Add your own API key" : "Create AI Connection"}</span>
                  </Button>
                )}
              </CardContent>
            </Card>
          ) : filteredConnections.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="p-12 text-center">
                <Search className="mx-auto mb-4 h-12 w-12 text-muted-foreground/60" />
                <h3 className="mb-2 text-lg font-semibold">No matching connections</h3>
                <p className="text-sm text-muted-foreground">
                  Try a different name, provider, model, or endpoint.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredConnections.map((connection) => (
                <Card key={connection.id} className="app-item">
                  <CardHeader className="flex-row items-center gap-3 space-y-0 p-5 pb-4">
                    <ProviderIcon provider={connection.providerKey} />
                    <div className="min-w-0">
                      <CardTitle className="text-base font-semibold">
                        <span className="block truncate" title={connection.name?.trim() || connection.aiModel}>
                          {connection.name?.trim() || connection.aiModel}
                        </span>
                      </CardTitle>
                      <CardDescription className="mt-0.5 text-xs">
                        {providerInfo[connection.providerKey]?.name ?? connection.providerKey}
                      </CardDescription>
                    </div>
                  </CardHeader>
                  <CardContent className="flex flex-1 flex-col gap-4 px-5 pb-5 pt-0">
                    <dl className="mb-auto grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 border-t pt-4 text-xs">
                      {connection.name?.trim() && (
                        <>
                          <dt className="text-muted-foreground">Model</dt>
                          <dd className="truncate text-right font-medium" title={connection.aiModel}>{connection.aiModel}</dd>
                        </>
                      )}
                      <dt className="text-muted-foreground">Created</dt>
                      <dd className="text-right font-medium">{new Date(connection.createdAt).toLocaleDateString()}</dd>
                      {connection.baseUrl && (
                        <>
                          <dt className="text-muted-foreground">
                            {connection.providerKey === "GOOGLE_VERTEX" ? "Project / Location" : "Endpoint"}
                          </dt>
                          <dd className="truncate text-right font-medium" title={connection.baseUrl}>{connection.baseUrl}</dd>
                        </>
                      )}
                      {connection.providerKey === "OPENAI_COMPATIBLE" && connection.customParameters && (
                        <>
                          <dt className="text-muted-foreground">Custom params</dt>
                          <dd className="text-right font-medium">Configured</dd>
                        </>
                      )}
                    </dl>

                    {canManageWorkspace() && currentWorkspace && (
                      <ReasoningEditor workspace={currentWorkspace.slug} scope={{ connectionId: connection.id }}
                        title={connection.aiModel} />
                    )}
                    {canManageWorkspace() && (
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1 shrink-0 h-9 font-semibold hover:bg-primary/10 hover:text-primary transition-colors hover:border-primary/40"
                          disabled={testingConnectionIds.has(connection.id)}
                          onClick={() => handleTestConnection(connection)}
                        >
                          {testingConnectionIds.has(connection.id) ? (
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          ) : (
                            <CheckCircle className="h-4 w-4 mr-2" />
                          )}
                          Test
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1 shrink-0 h-9 font-semibold hover:bg-primary/10 hover:text-primary transition-colors hover:border-primary/40"
                          onClick={() => handleEditConnection(connection)}
                        >
                          <Edit className="h-4 w-4 mr-2" />
                          Edit
                        </Button>
                        <Button
                          variant="outline"
                          size="icon"
                          aria-label={`Delete ${connection.name?.trim() || connection.aiModel}`}
                          onClick={() => handleDeleteConnection(connection.id)}
                          className="h-9 w-9 shrink-0 text-destructive border-border/60 hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30 transition-colors"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* Overview Section */}
          {connections.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-8">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center">
                    <Brain className="mr-2 h-5 w-5" />
                    Total Connections
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{connections.length}</div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center">
                    <Settings className="mr-2 h-5 w-5" />
                    Active Providers
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {new Set(connections.map((c) => c.providerKey)).size}
                  </div>
                  <div className="text-sm text-muted-foreground mt-2">
                    Unique AI providers configured
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center">
                    <CheckCircle className="mr-2 h-5 w-5" />
                    Models Available
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {new Set(connections.map((c) => c.aiModel)).size}
                  </div>
                  <div className="text-sm text-muted-foreground mt-2">
                    Different AI models configured
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
