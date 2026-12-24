/**
 * Proxy Router iPhone PWA — API Client & iOS Profile URL Builders
 */

export const PROTOCOL_PORTS = {
  http: 3128,
  https: 8443,
  socks5: 1080,
};

export function normalizeBaseUrl(rawUrl) {
  const trimmed = (rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) {
    return typeof window !== 'undefined' ? window.location.origin : '';
  }
  if (!/^https?:\/\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

export function resolveProxyHostFromConfig(serverConfig) {
  if (serverConfig?.proxyHost?.trim()) {
    return serverConfig.proxyHost.trim().replace(/^https?:\/\//, '').replace(/[:/].*$/, '');
  }
  const base = normalizeBaseUrl(serverConfig?.apiUrl);
  try {
    return new URL(base).hostname;
  } catch {
    return '';
  }
}

async function requestJson(url, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeout || 9000);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
    const text = await res.text();
    let data = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { raw: text };
    }
    if (!res.ok) {
      throw new Error(data.error || data.detail || `HTTP ${res.status}`);
    }
    return data;
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchHealth(apiUrl) {
  const base = normalizeBaseUrl(apiUrl);
  const start = performance.now();
  const data = await requestJson(`${base}/health`, { method: 'GET', timeout: 6000 });
  const latencyMs = Math.round(performance.now() - start);
  return { ...data, latencyMs };
}

export async function fetchMyIp(apiUrl) {
  const base = normalizeBaseUrl(apiUrl);
  try {
    const data = await requestJson(`${base}/api/my-ip`, { method: 'GET', timeout: 5000 });
    if (data?.ip && data.ip !== '127.0.0.1' && data.ip !== '::1') {
      return data.ip;
    }
  } catch {
    // Fallback to public ipify
  }
  const fallback = await requestJson('https://api.ipify.org?format=json', { method: 'GET', timeout: 6000 });
  return fallback.ip;
}

export async function addWhitelistIp(apiUrl, token, ip) {
  const base = normalizeBaseUrl(apiUrl);
  return requestJson(`${base}/api/whitelist`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(ip ? { ip } : {}),
  });
}

export async function removeWhitelistIp(apiUrl, token, ip) {
  const base = normalizeBaseUrl(apiUrl);
  return requestJson(`${base}/api/whitelist`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ ip }),
  });
}

export async function listWhitelistIps(apiUrl, token) {
  const base = normalizeBaseUrl(apiUrl);
  return requestJson(`${base}/api/whitelist`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function pruneWhitelistIps(apiUrl, token, keepIp) {
  const base = normalizeBaseUrl(apiUrl);
  return requestJson(`${base}/api/whitelist/prune`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(keepIp ? { keepIp } : {}),
  });
}

export async function fetchDiagnostics(apiUrl, token) {
  const base = normalizeBaseUrl(apiUrl);
  return requestJson(`${base}/api/diagnostics`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
    timeout: 6000,
  });
}

export async function fetchServerMetrics(apiUrl, token) {
  const base = normalizeBaseUrl(apiUrl);
  return requestJson(`${base}/api/metrics`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
    timeout: 6000,
  });
}

export async function fetchServerRules(apiUrl, token) {
  const base = normalizeBaseUrl(apiUrl);
  return requestJson(`${base}/api/rules`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function saveServerRules(apiUrl, token, rules) {
  const base = normalizeBaseUrl(apiUrl);
  return requestJson(`${base}/api/rules`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(rules),
  });
}

export async function triggerQuickWhitelist(apiUrl, token) {
  const base = normalizeBaseUrl(apiUrl);
  return requestJson(`${base}/api/quick-whitelist?token=${encodeURIComponent(token)}`, {
    method: 'GET',
  });
}

// ── iOS Profile & Subscription URL Builders ──────────────────────────────────
export function buildPacUrl(apiUrl, token) {
  if (!token) return '';
  return `${normalizeBaseUrl(apiUrl)}/pac/${encodeURIComponent(token)}.pac`;
}

export function buildSubUrl(apiUrl, token, format) {
  if (!token) return '';
  return `${normalizeBaseUrl(apiUrl)}/sub/${format}/${encodeURIComponent(token)}`;
}

export function buildShortcutUrl(apiUrl, token) {
  if (!token) return '';
  return `${normalizeBaseUrl(apiUrl)}/api/quick-whitelist?token=${encodeURIComponent(token)}`;
}

export function buildDohProfileUrl(apiUrl, provider) {
  return `${normalizeBaseUrl(apiUrl)}/api/dns-profile/${encodeURIComponent(provider)}.mobileconfig`;
}

export function buildWifiPacProfileUrl(apiUrl, token, ssid) {
  if (!token || !ssid?.trim()) return '';
  return `${normalizeBaseUrl(apiUrl)}/api/wifi-pac-profile/${encodeURIComponent(token)}.mobileconfig?ssid=${encodeURIComponent(ssid.trim())}`;
}

export function buildSingboxImportUri(singboxUrl) {
  if (!singboxUrl) return '';
  return `sing-box://import-remote-profile?url=${encodeURIComponent(singboxUrl)}#ProxyRouter`;
}

export function buildKaringImportUri(clashUrl) {
  if (!clashUrl) return '';
  return `karing://install-config?url=${encodeURIComponent(clashUrl)}&name=ProxyRouter`;
}

export function buildStashImportUri(clashUrl) {
  if (!clashUrl) return '';
  return `stash://install-config?url=${encodeURIComponent(clashUrl)}`;
}

export function buildShadowrocketNodeUri(serverConfig) {
  const host = resolveProxyHostFromConfig(serverConfig);
  if (!host) return '';
  const proto = serverConfig?.proxyProtocol || 'http';
  const port = serverConfig?.proxyPort || PROTOCOL_PORTS[proto] || 3128;
  const label = encodeURIComponent(`ProxyRouter-${proto.toUpperCase()}`);

  if (proto === 'socks5') {
    const encoded = btoa(`:${''}@${host}:${port}`).replace(/=+$/, '');
    return `socks://${encoded}#${label}`;
  }
  const scheme = proto === 'https' ? 'https' : 'http';
  const base64 = btoa(`@${host}:${port}`).replace(/=+$/, '');
  const query = proto === 'https' ? '?tls=1&allowInsecure=1' : '';
  return `${scheme}://${base64}${query}#${label}`;
}
