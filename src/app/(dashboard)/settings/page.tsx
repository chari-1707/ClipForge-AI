import { getServiceReadiness, isClerkConfigured, isDatabaseEnvConfigured } from "@/config/env";
import { ApiKeysClient } from "@/components/settings/api-keys-client";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default function SettingsPage() {
  const readiness = getServiceReadiness();
  const keysEnabled = isClerkConfigured() && isDatabaseEnvConfigured();

  const items = [
    { label: "Neon PostgreSQL", ok: readiness.database, note: "DATABASE_URL / DIRECT_URL" },
    { label: "Clerk Authentication", ok: readiness.clerk, note: "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY" },
    { label: "Cloudinary Media Storage", ok: readiness.cloudinary, note: "CLOUDINARY_CLOUD_NAME / API_KEY / SECRET" },
    { label: "Redis / BullMQ Queue", ok: readiness.redis, note: "REDIS_URL" },
    { label: `AI Speech-to-Text (${readiness.ai.sttProvider})`, ok: readiness.ai.stt, note: "GROQ_API_KEY or OPENAI_API_KEY" },
    { label: `AI LLM (${readiness.ai.llmProvider})`, ok: readiness.ai.llm, note: "GROQ_API_KEY / GEMINI_API_KEY / OPENAI_API_KEY" },
    { label: `AI Embeddings (${readiness.ai.embeddingProvider})`, ok: readiness.ai.embeddings, note: "GEMINI_API_KEY or OPENAI_API_KEY" },
    { label: "Stripe Billing (Optional)", ok: Boolean(process.env.STRIPE_SECRET_KEY?.trim()), note: "STRIPE_SECRET_KEY / STRIPE_WEBHOOK_SECRET" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#71717a]">
          Environment & Security
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-[-0.03em] text-[#f4f4f5] sm:text-3xl">
          Settings
        </h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Integration Readiness</CardTitle>
          <CardDescription>
            Live boolean checks against server environment variables (secret values are never exposed).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="divide-y divide-white/[0.06]">
            {items.map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between gap-4 py-3"
              >
                <div>
                  <p className="text-xs font-medium text-[#f4f4f5]">{item.label}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-[#71717a]">{item.note}</p>
                </div>
                <Badge variant={item.ok ? "success" : "warning"}>
                  {item.ok ? "Configured" : "Not Set"}
                </Badge>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <ApiKeysClient enabled={keysEnabled} />
    </div>
  );
}
