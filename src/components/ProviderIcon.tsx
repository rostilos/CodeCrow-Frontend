import { GitBranch, Server } from "lucide-react";
import type { AIProviderKey } from "@/api_service/ai/aiConnectionService";
import type { VcsProvider } from "@/api_service/project/projectService";
import anthropic from "@/assets/providers/anthropic.svg";
import bitbucket from "@/assets/providers/bitbucket.png";
import gemini from "@/assets/providers/gemini.svg";
import github from "@/assets/providers/github.png";
import gitlab from "@/assets/providers/gitlab.png";
import openai from "@/assets/providers/openai.svg";
import openrouter from "@/assets/providers/openrouter.svg";
import vertex from "@/assets/providers/vertex-ai.svg";

type Provider = AIProviderKey | VcsProvider;
export const providerInfo: Record<Provider, { name: string; logo?: string; className?: string }> = {
  GITHUB: { name: "GitHub", logo: github, className: "dark:invert" },
  GITLAB: { name: "GitLab", logo: gitlab },
  BITBUCKET_CLOUD: { name: "Bitbucket Cloud", logo: bitbucket },
  BITBUCKET_SERVER: { name: "Bitbucket Server", logo: bitbucket },
  OPENAI: { name: "OpenAI", logo: openai, className: "scale-125 invert dark:invert-0" },
  ANTHROPIC: { name: "Anthropic", logo: anthropic },
  OPENROUTER: { name: "OpenRouter", logo: openrouter },
  GOOGLE: { name: "Google AI", logo: gemini },
  GOOGLE_VERTEX: { name: "Google Vertex AI", logo: vertex },
  OPENAI_COMPATIBLE: { name: "OpenAI-compatible endpoint" },
};

export function ProviderIcon({ provider }: { provider?: Provider | null }) {
  const info = provider && providerInfo[provider];
  const Fallback = provider === "OPENAI_COMPATIBLE" ? Server : GitBranch;
  return (
    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border bg-muted/40" aria-hidden="true">
      {info?.logo ? (
        <img src={info.logo} alt="" className={`h-6 w-6 object-contain ${info.className ?? ""}`} />
      ) : (
        <Fallback className="h-5 w-5 text-muted-foreground" />
      )}
    </div>
  );
}
