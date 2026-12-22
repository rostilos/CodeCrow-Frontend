export const DOMAINS = {
  /** Static content site (landing page, docs, blog) */
  app: import.meta.env.VITE_APP_URL?.trim().replace(/\/+$/, "") || "https://codecrow.app",

  /** This site — cloud dashboard & auth */
  cloud: import.meta.env.VITE_CLOUD_URL?.trim().replace(/\/+$/, "") || "https://codecrow.cloud",
} as const;

/** Pre-built cross-domain links used throughout the app */
export const CROSS_LINKS = {
  // Static site
  home: DOMAINS.app,
  docs: `${DOMAINS.app}/docs`,
  pricing: `${DOMAINS.app}/pricing`,
  docsGettingStarted: `${DOMAINS.app}/docs/getting-started`,
  blog: `${DOMAINS.app}/blog`,

  // ── Cloud (this site) ─────────────────────────────────
  login: "/login",
  register: "/register",
  dashboard: "/workspace",
  forgotPassword: "/forgot-password",
} as const;
