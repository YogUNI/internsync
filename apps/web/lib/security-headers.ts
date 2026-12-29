/** Security headers and CSP builder for Next.js responses (docs/08 §3, docs/10 6.5). */

export type SecurityHeader = {
  key: string;
  value: string;
};

export type SecurityHeaderOptions = {
  supabaseUrl?: string;
  apiUrl?: string;
  isDev?: boolean;
};

function toOrigin(raw: string | undefined): string | null {
  if (!raw) {
    return null;
  }
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

function toWebsocketOrigin(origin: string): string | null {
  if (origin.startsWith("https://")) {
    return `wss://${origin.slice("https://".length)}`;
  }
  if (origin.startsWith("http://")) {
    return `ws://${origin.slice("http://".length)}`;
  }
  return null;
}

export function buildContentSecurityPolicy(
  options: SecurityHeaderOptions = {},
): string {
  const isDev = options.isDev ?? process.env.NODE_ENV !== "production";
  const supabaseOrigin = toOrigin(
    options.supabaseUrl ?? process.env.NEXT_PUBLIC_SUPABASE_URL,
  );
  const apiOrigin = toOrigin(
    options.apiUrl ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000",
  );

  const connectSources = new Set<string>(["'self'", "blob:"]);
  if (supabaseOrigin) {
    connectSources.add(supabaseOrigin);
    const wsOrigin = toWebsocketOrigin(supabaseOrigin);
    if (wsOrigin) {
      connectSources.add(wsOrigin);
    }
  }
  if (apiOrigin) {
    connectSources.add(apiOrigin);
  }

  const scriptSources = ["'self'", "'unsafe-inline'"];
  if (isDev) {
    scriptSources.push("'unsafe-eval'");
  }

  const directives = [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    `script-src ${scriptSources.join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    `connect-src ${Array.from(connectSources).join(" ")}`,
  ];

  const remoteOrigins = [supabaseOrigin, apiOrigin].filter(
    (origin): origin is string => origin !== null,
  );
  const allRemoteHttps =
    remoteOrigins.length > 0 &&
    remoteOrigins.every((origin) => origin.startsWith("https://"));

  if (!isDev && allRemoteHttps) {
    directives.push("upgrade-insecure-requests");
  }

  return directives.join("; ");
}

export function buildSecurityHeaders(
  options: SecurityHeaderOptions = {},
): SecurityHeader[] {
  return [
    {
      key: "Content-Security-Policy",
      value: buildContentSecurityPolicy(options),
    },
    {
      key: "Strict-Transport-Security",
      value: "max-age=31536000; includeSubDomains",
    },
    {
      key: "X-Content-Type-Options",
      value: "nosniff",
    },
    {
      key: "X-Frame-Options",
      value: "DENY",
    },
    {
      key: "Referrer-Policy",
      value: "strict-origin-when-cross-origin",
    },
    {
      key: "Permissions-Policy",
      value: "camera=(), geolocation=(), payment=(), usb=(), microphone=(self)",
    },
  ];
}
