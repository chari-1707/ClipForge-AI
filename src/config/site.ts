export const siteConfig = {
  name: "ClipForge AI",
  tagline: "Precision video engineering & AI intelligence in one studio.",
  description:
    "Compress video without sacrificing clarity, generate frame-accurate subtitles, translate across languages, summarize with chapters, and query every spoken second with grounded RAG.",
  url: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  navigation: {
    marketing: [
      { label: "Features", href: "/features" },
      { label: "Pipeline", href: "/#pipeline" },
      { label: "Pricing", href: "/pricing" },
    ],
    dashboard: [
      {
        group: "Workspace",
        items: [
          { label: "Overview", href: "/dashboard", icon: "layout-dashboard" },
          { label: "Upload", href: "/upload", icon: "upload" },
          { label: "Video Library", href: "/videos", icon: "film" },
        ],
      },
      {
        group: "Intelligence",
        items: [
          { label: "AI Tools", href: "/ai-tools", icon: "sparkles" },
          { label: "Processing Queue", href: "/jobs", icon: "activity" },
        ],
      },
      {
        group: "System",
        items: [
          { label: "Workspaces", href: "/workspaces", icon: "layers" },
          { label: "Billing & Credits", href: "/billing", icon: "credit-card" },
          { label: "Settings", href: "/settings", icon: "settings" },
        ],
      },
    ],
  },
} as const;
