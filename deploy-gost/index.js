/**
 * Proxy Router – Kernel-level Whitelist API, Dynamic PAC, iOS Subscriptions & PWA Server
 * Node.js + Express (GOST v3 + nftables)
 *
 * Endpoints:
 *   GET    /health                               → { ok, engine, timestamp }
 *   GET    /api/status                           → { ok, status, engine }
 *   GET    /api/my-ip                            → { ip }
 *   POST   /api/whitelist                        → Add IP (Bearer auth)
 *   DELETE /api/whitelist                        → Remove IP (Bearer auth)
 *   GET    /api/whitelist                        → List whitelisted IPs (Bearer auth)
 *   GET    /api/quick-whitelist?token=...        → Apple Shortcuts 1-tap IP whitelist
 *   GET    /api/rules                            → Get per-token routing rules (Bearer auth)
 *   PUT    /api/rules                            → Save per-token routing rules (Bearer auth)
 *   GET    /pac/:token.pac                       → Dynamic PAC file for iOS Wi-Fi
 *   GET    /sub/clash/:token                     → Stash / Clash YAML profile
 *   GET    /sub/singbox/:token                   → Sing-box JSON profile
 *   GET    /sub/shadowrocket/:token              → Shadowrocket .conf profile
 *   GET    /api/dns-profile/:provider.mobileconfig → iOS DoH DNS profile (cloudflare|adguard|google|quad9)
 *   Static PWA                                   → Serves PWA_DIST_DIR (default ./public)
 */

'use strict';

const express      = require('express');
const crypto       = require('crypto');
const net          = require('net');
const { execFile } = require('child_process');
const path         = require('path');
const fs           = require('fs');
const os           = require('os');

// ── Config ────────────────────────────────────────────────────────────────────
const PORT           = parseInt(process.env.PORT ?? '1135', 10);
const AUTH_TOKEN     = process.env.AUTH_TOKEN ?? '';
const AUTH_TOKENS    = (process.env.AUTH_TOKENS ?? '').split(',').map(t => t.trim()).filter(Boolean);
const TOKENS_FILE    = process.env.TOKENS_FILE ?? path.join(__dirname, 'tokens.json');
const SCRIPT         = process.env.IP_MANAGER_SCRIPT ?? (fs.existsSync('/usr/local/bin/ip_manager.sh') ? '/usr/local/bin/ip_manager.sh' : path.join(__dirname, 'ip_manager.sh'));
const WHITELIST_FILE = process.env.WHITELIST_FILE ?? '/etc/gost/whitelist.txt';
const LOG_FILE       = process.env.LOG_FILE ?? path.join(__dirname, 'logs', 'api.log');
const RULES_DIR      = process.env.RULES_DIR ?? path.join(__dirname, 'data', 'rules');
const SERVER_HOST    = (process.env.SERVER_HOST ?? '').trim();
const PWA_DIST_DIR   = process.env.PWA_DIST_DIR ?? (
  fs.existsSync(path.join(__dirname, 'public', 'index.html'))
    ? path.join(__dirname, 'public')
    : path.join(__dirname, '..', 'proxy-router-pwa', 'dist')
);

const AVAILABLE_PORTS = { http: 3128, https: 8443, socks5: 1080 };

// ── Default Preset Sites (synced with Proxy Router Desktop & PWA) ─────────────
const DEFAULT_PRESET_SITES = [
  {
    id: 'gemini',
    enabled: true,
    hosts: [
      'gemini.google.com', 'bard.google.com', 'notebook.google', '*.notebook.google',
      'notebooklm.google', '*.notebooklm.google', 'notebook.google.com', '*.notebook.google.com',
      'notebooklm.google.com', '*.notebooklm.google.com', 'clientlog.cloud.google', 'cloud.google',
      'proactivebackend-pa.googleapis.com', 'generativelanguage.googleapis.com',
      'alkalimakersuite-pa.clients6.google.com', 'alkalimakersuite-pa.googleapis.com',
      'apis.google.com', 'accounts.google.com', 'ssl.gstatic.com', 'www.gstatic.com',
      'gstatic.com', 'googleusercontent.com', 'deepmind.google', 'aistudio.google.com',
      'googleapis.com', 'clients6.google.com',
    ],
  },
  {
    id: 'notebooklm',
    enabled: true,
    hosts: [
      'notebook.google', '*.notebook.google', 'notebooklm.google', '*.notebooklm.google',
      'notebook.google.com', '*.notebook.google.com', 'notebooklm.google.com', '*.notebooklm.google.com',
      'clientlog.cloud.google', 'cloud.google', 'apis.google.com', 'accounts.google.com',
      'ssl.gstatic.com', 'www.gstatic.com', 'gstatic.com', 'googleusercontent.com',
      'googleapis.com', 'clients6.google.com',
    ],
  },
  {
    id: 'aistudio',
    enabled: true,
    hosts: [
      'aistudio.google.com', 'ai.google.dev', 'makersuite.google.com',
      'generativelanguage.googleapis.com', 'alkalimakersuite-pa.clients6.google.com',
      'apis.google.com', 'accounts.google.com', 'googleapis.com',
      'googleusercontent.com', 'gstatic.com',
    ],
  },
  {
    id: 'antigravity',
    enabled: true,
    hosts: [
      '*.antigravity.google', 'antigravity.google', '*.deepmind.google',
      'daily-cloudcode-pa.googleapis.com', 'cloudcode-pa.googleapis.com',
      'cloudaicompanion.googleapis.com', 'oauth2.googleapis.com',
      'accounts.google.com', 'googleapis.com', 'deepmind.google', '*.deepmind.com',
    ],
  },
  {
    id: 'stitch',
    enabled: true,
    hosts: ['stitch.withgoogle.com', '*.stitch.withgoogle.com'],
  },
  {
    id: 'chatgpt',
    enabled: true,
    hosts: ['chatgpt.com', 'chat.openai.com', 'oaistatic.com', 'oaiusercontent.com', 'openai.com'],
  },
  {
    id: 'openai_api',
    enabled: true,
    hosts: ['api.openai.com', 'platform.openai.com', 'openai.com'],
  },
  {
    id: 'claude_web',
    enabled: true,
    hosts: ['claude.ai', 'anthropic.com', 'claudeusercontent.com'],
  },
  {
    id: 'anthropic_api',
    enabled: true,
    hosts: ['api.anthropic.com', '*.anthropic.com'],
  },
  {
    id: 'openrouter',
    enabled: false,
    hosts: ['openrouter.ai', '*.openrouter.ai'],
  },
  {
    id: 'groq',
    enabled: false,
    hosts: ['groq.com', 'api.groq.com', '*.groq.com'],
  },
  {
    id: 'perplexity',
    enabled: false,
    hosts: ['perplexity.ai', '*.perplexity.ai'],
  },
  {
    id: 'deepl',
    enabled: true,
    hosts: [
      'deepl.com', '*.deepl.com', 'www.deepl.com', 'api.deepl.com', 'api-free.deepl.com',
      'static.deepl.com', 's.deepl.com', 'w.deepl.com', 'identity.deepl.com', 'dict.deepl.com',
      'linguee.com', '*.linguee.com', 'deepl-partners.com', '*.deepl-partners.com',
    ],
  },
  {
    id: 'huggingface',
    enabled: false,
    hosts: ['huggingface.co', '*.huggingface.co', 'api-inference.huggingface.co'],
  },
  {
    id: 'midjourney',
    enabled: false,
    hosts: ['midjourney.com', '*.midjourney.com'],
  },
];

// ── Ensure directories ───────────────────────────────────────────────────────
const logDir = path.dirname(LOG_FILE);
if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });
if (!fs.existsSync(RULES_DIR)) fs.mkdirSync(RULES_DIR, { recursive: true });

function log(level, msg, meta = {}) {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    msg,
    ...meta,
  });
  try {
    fs.appendFileSync(LOG_FILE, line + os.EOL);
  } catch { /* ignore log write failures */ }
  console.log(line);
}

// ── Token validation helper ──────────────────────────────────────────────────
function isTokenValid(token) {
  if (!token) return false;

  if (AUTH_TOKEN && token === AUTH_TOKEN) return { valid: true, user: 'primary' };
  if (AUTH_TOKENS.includes(token)) return { valid: true, user: 'env-user' };

  const candidateFiles = [
    TOKENS_FILE,
    '/opt/proxy-whitelist-api/tokens.json',
    path.join(__dirname, 'tokens.json'),
  ];

  const seen = new Set();
  for (const file of candidateFiles) {
    if (!file || seen.has(file)) continue;
    seen.add(file);

    if (fs.existsSync(file)) {
      try {
        let raw = fs.readFileSync(file, 'utf8').trim();
        raw = raw.replace(/,\s*([}\]])/g, '$1');
        const data = JSON.parse(raw);
        if (Array.isArray(data) && data.includes(token)) {
          return { valid: true, user: 'token-list' };
        }
        if (typeof data === 'object' && data !== null && data[token]) {
          return { valid: true, user: data[token] };
        }
      } catch (err) {
        log('warn', `Failed to parse ${file}`, { error: err.message });
      }
    }
  }

  return false;
}

// ── IP validation & extraction ───────────────────────────────────────────────
function isValidIp(ip) {
  if (typeof ip !== 'string') return false;
  const parts = ip.trim().split('.');
  if (parts.length !== 4) return false;
  return parts.every(p => {
    const n = Number(p);
    return Number.isInteger(n) && n >= 0 && n <= 255 && String(n) === p;
  });
}

function extractClientIp(req) {
  const cfIp = (req.headers['cf-connecting-ip'] ?? '').toString().trim().replace(/^::ffff:/, '');
  if (cfIp && isValidIp(cfIp)) return cfIp;

  const realIp = (req.headers['x-real-ip'] ?? '').toString().trim().replace(/^::ffff:/, '');
  if (realIp && isValidIp(realIp)) return realIp;

  const forwarded = (req.headers['x-forwarded-for'] ?? '').toString();
  if (forwarded) {
    const first = forwarded.split(',')[0].trim().replace(/^::ffff:/, '');
    if (isValidIp(first)) return first;
  }
  const raw = (req.socket?.remoteAddress ?? '').replace(/^::ffff:/, '');
  return raw;
}

function runScript(action, ip) {
  return new Promise((resolve, reject) => {
    const args = ip ? [action, ip] : [action];
    execFile(SCRIPT, args, { timeout: 8000 }, (err, stdout, stderr) => {
      if (err) {
        return reject(new Error(stderr.trim() || stdout.trim() || err.message));
      }
      resolve(stdout.trim());
    });
  });
}

// ── Per-token Rules Storage (SHA-256 hashed filename) ────────────────────────
function getRulesFilePath(token) {
  const hash = crypto.createHash('sha256').update(String(token)).digest('hex');
  return path.join(RULES_DIR, `${hash}.json`);
}

function getDefaultRules() {
  return {
    proxyMode: 'split',
    protocol: 'http',
    proxyPort: 3128,
    proxyHost: '',
    enabledPresetIds: DEFAULT_PRESET_SITES.filter(s => s.enabled).map(s => s.id),
    customDomains: [],
    updatedAt: new Date().toISOString(),
  };
}

function loadUserRules(token) {
  const file = getRulesFilePath(token);
  if (!fs.existsSync(file)) return getDefaultRules();
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    return {
      ...getDefaultRules(),
      ...data,
      enabledPresetIds: Array.isArray(data.enabledPresetIds) ? data.enabledPresetIds : getDefaultRules().enabledPresetIds,
      customDomains: Array.isArray(data.customDomains) ? data.customDomains : [],
    };
  } catch (err) {
    log('warn', 'Failed to read rules file, falling back to defaults', { error: err.message });
    return getDefaultRules();
  }
}

function saveUserRules(token, payload) {
  const current = loadUserRules(token);
  const validProtocols = ['http', 'https', 'socks5'];
  const protocol = validProtocols.includes(payload.protocol) ? payload.protocol : current.protocol;
  const proxyMode = payload.proxyMode === 'global' ? 'global' : 'split';
  const proxyPort = Number.isInteger(Number(payload.proxyPort)) && Number(payload.proxyPort) > 0
    ? Number(payload.proxyPort)
    : (AVAILABLE_PORTS[protocol] || 3128);

  const enabledPresetIds = Array.isArray(payload.enabledPresetIds)
    ? payload.enabledPresetIds.filter(id => typeof id === 'string' && id.length <= 64)
    : current.enabledPresetIds;

  const customDomains = Array.isArray(payload.customDomains)
    ? [...new Set(
        payload.customDomains
          .map(d => (typeof d === 'string' ? d : (d?.host || d?.domain || '')))
          .map(d => d.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^\*\./, '').replace(/^\./, ''))
          .filter(d => d && /^[a-z0-9.-]+\.[a-z]{2,}$/.test(d))
      )].slice(0, 500)
    : current.customDomains;

  const proxyHost = typeof payload.proxyHost === 'string'
    ? payload.proxyHost.trim().replace(/^https?:\/\//, '').replace(/[:/].*$/, '')
    : current.proxyHost;

  const next = {
    proxyMode,
    protocol,
    proxyPort,
    proxyHost,
    enabledPresetIds,
    customDomains,
    updatedAt: new Date().toISOString(),
  };

  if (!fs.existsSync(RULES_DIR)) fs.mkdirSync(RULES_DIR, { recursive: true });
  fs.writeFileSync(getRulesFilePath(token), JSON.stringify(next, null, 2), 'utf8');
  return next;
}

// ── Domain resolution & Generators (PAC / Clash / Sing-box / Shadowrocket) ───
function resolveProxyHost(req, rules) {
  if (rules.proxyHost) return rules.proxyHost;
  if (SERVER_HOST) return SERVER_HOST;
  const hostHeader = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();
  return hostHeader.replace(/:\d+$/, '') || '127.0.0.1';
}

function collectRoutedDomains(rules) {
  const enabledSet = new Set(rules.enabledPresetIds || []);
  const rawHosts = [];

  for (const site of DEFAULT_PRESET_SITES) {
    if (enabledSet.has(site.id)) {
      rawHosts.push(...site.hosts);
    }
  }
  for (const custom of (rules.customDomains || [])) {
    rawHosts.push(custom);
  }

  const seen = new Set();
  const normalized = [];
  for (const raw of rawHosts) {
    const domain = String(raw || '')
      .trim()
      .replace(/^\*\./, '')
      .replace(/^\./, '')
      .toLowerCase();
    if (!domain || seen.has(domain)) continue;
    seen.add(domain);
    normalized.push(domain);
  }
  return normalized;
}

function generatePacScript(host, rules) {
  // iOS Wi-Fi PAC reliably supports HTTP (:3128) and SOCKS5 (:1080); fallback https -> http for PAC
  const proto = rules.protocol === 'socks5' ? 'socks5' : 'http';
  const port = proto === 'socks5' ? (rules.protocol === 'socks5' ? rules.proxyPort : 1080) : (rules.protocol === 'http' ? rules.proxyPort : 3128);
  const proxyDirective = proto === 'socks5' ? `SOCKS5 ${host}:${port}; PROXY ${host}:3128` : `PROXY ${host}:${port}`;

  if (rules.proxyMode === 'global') {
    return `// Proxy Router Dynamic PAC (GLOBAL Mode)
// Updated: ${rules.updatedAt}

function FindProxyForURL(url, host) {
  host = (host || "").toLowerCase();
  if (isPlainHostName(host) || host === "localhost" || host === "127.0.0.1" || isInNet(host, "192.168.0.0", "255.255.0.0") || isInNet(host, "10.0.0.0", "255.0.0.0")) {
    return "DIRECT";
  }
  return "${proxyDirective}";
}
`;
  }

  const domains = collectRoutedDomains(rules);
  const conditions = domains.map(
    d => `    shExpMatch(host, "${d}") || shExpMatch(host, "*.${d}")`
  );
  const matchBlock = conditions.length
    ? `  if (\n${conditions.join(' ||\n')}\n  ) {\n    return proxy;\n  }`
    : '  // No routed domains enabled';

  return `// Proxy Router Dynamic PAC (SPLIT Mode)
// Domains: ${domains.length} | Updated: ${rules.updatedAt}

function FindProxyForURL(url, host) {
  var proxy = "${proxyDirective}";
  host = (host || "").toLowerCase();

  if (isPlainHostName(host) || host === "localhost" || host === "127.0.0.1") {
    return "DIRECT";
  }

${matchBlock}

  return "DIRECT";
}
`;
}

function generateClashYaml(host, rules) {
  const domains = collectRoutedDomains(rules);
  const proto = rules.protocol || 'http';
  const port = rules.proxyPort || AVAILABLE_PORTS[proto] || 3128;

  const proxyType = proto === 'socks5' ? 'socks5' : 'http';
  const tlsLines = proto === 'https'
    ? '    tls: true\n    skip-cert-verify: true\n'
    : '';

  const ruleLines = rules.proxyMode === 'global'
    ? ['  - MATCH,ProxyRouter']
    : [
        ...domains.map(d => `  - DOMAIN-SUFFIX,${d},ProxyRouter`),
        '  - MATCH,DIRECT',
      ];

  return `# Proxy Router — Stash / Clash Configuration
# Updated: ${rules.updatedAt}
mixed-port: 7890
allow-lan: false
mode: rule
log-level: warning

proxies:
  - name: "ProxyRouter"
    type: ${proxyType}
    server: ${host}
    port: ${port}
${tlsLines}
proxy-groups:
  - name: "Proxy"
    type: select
    proxies:
      - ProxyRouter
      - DIRECT

rules:
${ruleLines.join('\n')}
`;
}

function generateSingboxJson(host, rules) {
  const domains = collectRoutedDomains(rules);
  const proto = rules.protocol || 'http';
  const port = rules.proxyPort || AVAILABLE_PORTS[proto] || 3128;

  const proxyOutbound = proto === 'socks5'
    ? {
        type: 'socks',
        tag: 'proxy-router',
        server: host,
        server_port: port,
        version: '5',
      }
    : {
        type: 'http',
        tag: 'proxy-router',
        server: host,
        server_port: port,
        ...(proto === 'https' ? { tls: { enabled: true, insecure: true } } : {}),
      };

  const routeRules = [
    { action: 'sniff' },
    { protocol: 'dns', action: 'hijack-dns' },
    { ip_is_private: true, outbound: 'direct' },
    ...(rules.proxyMode === 'global'
      ? []
      : (domains.length ? [{ domain_suffix: domains, outbound: 'proxy-router' }] : [])),
  ];

  return {
    log: { level: 'warn' },
    dns: {
      servers: [
        { tag: 'cloudflare', type: 'https', server: '1.1.1.1' },
      ],
      final: 'cloudflare',
    },
    inbounds: [
      {
        type: 'tun',
        tag: 'tun-in',
        address: ['172.19.0.1/30'],
        mtu: 9000,
        auto_route: true,
        strict_route: true,
        stack: 'system',
      },
    ],
    outbounds: [
      proxyOutbound,
      { type: 'direct', tag: 'direct' },
    ],
    route: {
      auto_detect_interface: true,
      default_domain_resolver: 'cloudflare',
      rules: routeRules,
      final: rules.proxyMode === 'global' ? 'proxy-router' : 'direct',
    },
  };
}

function generateShadowrocketConf(host, rules) {
  const domains = collectRoutedDomains(rules);
  const lines = [
    '# Proxy Router — Shadowrocket Rules Config',
    `# Server: ${host}:${rules.proxyPort || 3128} (${(rules.protocol || 'http').toUpperCase()})`,
    `# Updated: ${rules.updatedAt}`,
    '',
    '[General]',
    'bypass-system = true',
    'skip-proxy = 192.168.0.0/16, 10.0.0.0/8, 172.16.0.0/12, localhost, *.local',
    'ipv6 = false',
    '',
    '[Rule]',
  ];

  if (rules.proxyMode === 'global') {
    lines.push('FINAL,PROXY');
  } else {
    for (const d of domains) {
      lines.push(`DOMAIN-SUFFIX,${d},PROXY`);
    }
    lines.push('FINAL,DIRECT');
  }

  return lines.join('\n') + '\n';
}

// ── iOS DoH .mobileconfig Generator ──────────────────────────────────────────
const DOH_PROVIDERS = {
  cloudflare: {
    name: 'Cloudflare DoH (1.1.1.1)',
    serverUrl: 'https://cloudflare-dns.com/dns-query',
    addresses: ['1.1.1.1', '1.0.0.1'],
  },
  adguard: {
    name: 'AdGuard DNS DoH (AdBlock)',
    serverUrl: 'https://dns.adguard-dns.com/dns-query',
    addresses: ['94.140.14.14', '94.140.15.15'],
  },
  google: {
    name: 'Google Public DNS DoH',
    serverUrl: 'https://dns.google/dns-query',
    addresses: ['8.8.8.8', '8.8.4.4'],
  },
  quad9: {
    name: 'Quad9 Security DoH (9.9.9.9)',
    serverUrl: 'https://dns.quad9.net/dns-query',
    addresses: ['9.9.9.9', '149.112.112.112'],
  },
};

function generateDohMobileconfig(providerKey) {
  const provider = DOH_PROVIDERS[providerKey];
  if (!provider) return null;

  const profileUuid = crypto.randomUUID().toUpperCase();
  const payloadUuid = crypto.randomUUID().toUpperCase();
  const addrXml = provider.addresses.map(ip => `          <string>${ip}</string>`).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>DNSSettings</key>
      <dict>
        <key>DNSProtocol</key>
        <string>HTTPS</string>
        <key>ServerAddresses</key>
        <array>
${addrXml}
        </array>
        <key>ServerURL</key>
        <string>${provider.serverUrl}</string>
      </dict>
      <key>PayloadDescription</key>
      <string>Encrypted DNS-over-HTTPS via ${provider.name}</string>
      <key>PayloadDisplayName</key>
      <string>${provider.name}</string>
      <key>PayloadIdentifier</key>
      <string>ru.diverlin.proxyrouter.dns.${providerKey}.${payloadUuid}</string>
      <key>PayloadType</key>
      <string>com.apple.dnsSettings.managed</string>
      <key>PayloadUUID</key>
      <string>${payloadUuid}</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
    </dict>
  </array>
  <key>PayloadDescription</key>
  <string>Installs ${provider.name} system-wide on iOS (Proxy Router)</string>
  <key>PayloadDisplayName</key>
  <string>Proxy Router DNS — ${provider.name}</string>
  <key>PayloadIdentifier</key>
  <string>ru.diverlin.proxyrouter.profile.${providerKey}</string>
  <key>PayloadOrganization</key>
  <string>Proxy Router</string>
  <key>PayloadRemovalDisallowed</key>
  <false/>
  <key>PayloadType</key>
  <string>Configuration</string>
  <key>PayloadUUID</key>
  <string>${profileUuid}</string>
  <key>PayloadVersion</key>
  <integer>1</integer>
</dict>
</plist>
`;
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function generateWifiPacMobileconfig(ssid, pacUrl) {
  const cleanSsid = String(ssid || '').trim();
  if (!cleanSsid || !pacUrl) return null;

  const profileUuid = crypto.randomUUID().toUpperCase();
  const payloadUuid = crypto.randomUUID().toUpperCase();

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>AutoJoin</key>
      <true/>
      <key>EncryptionType</key>
      <string>Any</string>
      <key>HIDDEN_NETWORK</key>
      <false/>
      <key>PayloadDescription</key>
      <string>Configures Proxy Router Auto-PAC for Wi-Fi ${escapeXml(cleanSsid)}</string>
      <key>PayloadDisplayName</key>
      <string>Wi-Fi PAC (${escapeXml(cleanSsid)})</string>
      <key>PayloadIdentifier</key>
      <string>ru.diverlin.proxyrouter.wifi.${payloadUuid}</string>
      <key>PayloadType</key>
      <string>com.apple.wifi.managed</string>
      <key>PayloadUUID</key>
      <string>${payloadUuid}</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
      <key>ProxyPACFallbackAllowed</key>
      <true/>
      <key>ProxyPACURL</key>
      <string>${escapeXml(pacUrl)}</string>
      <key>ProxyType</key>
      <string>Auto</string>
      <key>SSID_STR</key>
      <string>${escapeXml(cleanSsid)}</string>
    </dict>
  </array>
  <key>PayloadDescription</key>
  <string>Installs Proxy Router PAC auto-proxy for Wi-Fi network ${escapeXml(cleanSsid)}</string>
  <key>PayloadDisplayName</key>
  <string>Proxy Router Wi-Fi — ${escapeXml(cleanSsid)}</string>
  <key>PayloadIdentifier</key>
  <string>ru.diverlin.proxyrouter.wifiprofile.${profileUuid}</string>
  <key>PayloadOrganization</key>
  <string>Proxy Router</string>
  <key>PayloadRemovalDisallowed</key>
  <false/>
  <key>PayloadType</key>
  <string>Configuration</string>
  <key>PayloadUUID</key>
  <string>${profileUuid}</string>
  <key>PayloadVersion</key>
  <integer>1</integer>
</dict>
</plist>
`;
}

function probeLocalTcpPort(port, timeoutMs = 800) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    socket.connect(port, '127.0.0.1');
  });
}

function getSystemdServiceStatus(serviceName) {
  return new Promise((resolve) => {
    execFile(
      'systemctl',
      ['show', serviceName, '--property=ActiveState,ActiveEnterTimestampMonotonic', '--no-pager'],
      { timeout: 2500 },
      (err, stdout) => {
        if (err || !stdout) {
          return resolve({ active: null, uptimeSec: null });
        }
        const map = {};
        stdout.split('\n').forEach((line) => {
          const idx = line.indexOf('=');
          if (idx > 0) map[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
        });
        const active = map.ActiveState === 'active';
        let uptimeSec = null;
        if (active && map.ActiveEnterTimestampMonotonic) {
          const startUs = Number(map.ActiveEnterTimestampMonotonic);
          if (Number.isFinite(startUs) && startUs > 0) {
            uptimeSec = Math.max(0, Math.floor(os.uptime() - startUs / 1e6));
          }
        }
        resolve({ active, uptimeSec });
      }
    );
  });
}

function readWhitelistIps() {
  if (!fs.existsSync(WHITELIST_FILE)) return [];
  return fs
    .readFileSync(WHITELIST_FILE, 'utf8')
    .split('\n')
    .map(l => l.trim())
    .filter(l => l && isValidIp(l));
}

// ── Express App ──────────────────────────────────────────────────────────────
const app = express();
app.set('trust proxy', true);
app.use(express.json({ limit: '256kb' }));

// ── CORS Middleware ──────────────────────────────────────────────────────────
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

// ── Auth middleware ──────────────────────────────────────────────────────────
function extractBearerToken(req) {
  const header = (req.headers['authorization'] ?? '').trim();
  const match = header.match(/^Bearer\s+(.+)$/i);
  let token = match ? match[1].trim() : header;
  token = token.replace(/^Bearer\s+/i, '').trim();
  if (!token && req.query?.token) {
    token = String(req.query.token).trim();
  }
  return token;
}

function requireAuth(req, res, next) {
  const token = extractBearerToken(req);
  const authResult = isTokenValid(token);
  if (!authResult) {
    log('warn', 'Unauthorized request', { ip: extractClientIp(req), path: req.path });
    return res.status(401).json({ error: 'Unauthorized: Invalid or missing Bearer token' });
  }

  req.authToken = token;
  req.authUserName = authResult.user;
  next();
}

// ── API Routes ───────────────────────────────────────────────────────────────

/** Health check */
app.get('/health', (_req, res) => {
  res.json({ ok: true, engine: 'gost-v3-nftables', pwa: true, timestamp: new Date().toISOString() });
});

/** Friendly status endpoint */
app.get('/api/status', (_req, res) => {
  res.json({ ok: true, status: 'online', engine: 'gost-v3-nftables', pwa: true });
});

/** Detect caller public IP */
app.get('/api/my-ip', (req, res) => {
  const ip = extractClientIp(req);
  res.json({ ok: true, ip });
});

/** Add IP to whitelist */
app.post('/api/whitelist', requireAuth, async (req, res) => {
  let targetIp = req.body?.ip;
  if (!targetIp) {
    targetIp = extractClientIp(req);
  }

  if (!targetIp || !isValidIp(targetIp)) {
    return res.status(400).json({ error: `Invalid or undetectable IP address: ${targetIp}` });
  }

  try {
    const out = await runScript('add', targetIp);
    log('info', `IP whitelisted: ${targetIp}`, { user: req.authUserName, output: out });
    res.json({ ok: true, ip: targetIp, action: 'added', user: req.authUserName, output: out });
  } catch (err) {
    log('error', `Failed to whitelist IP: ${targetIp}`, { error: err.message });
    res.status(500).json({ error: 'Script execution failed', detail: err.message });
  }
});

/** Apple Shortcuts quick 1-tap whitelist (GET or POST with ?token=...) */
async function handleQuickWhitelist(req, res) {
  const targetIp = (req.query?.ip || req.body?.ip || '').toString().trim() || extractClientIp(req);
  if (!targetIp || !isValidIp(targetIp)) {
    return res.status(400).json({ ok: false, error: `Invalid IP: ${targetIp}` });
  }
  try {
    const out = await runScript('add', targetIp);
    log('info', `Quick whitelist (Shortcuts): ${targetIp}`, { user: req.authUserName, output: out });
    res.json({
      ok: true,
      ip: targetIp,
      user: req.authUserName,
      message: `IP ${targetIp} authorized in Proxy Router`,
    });
  } catch (err) {
    log('error', `Quick whitelist failed: ${targetIp}`, { error: err.message });
    res.status(500).json({ ok: false, error: err.message });
  }
}
app.get('/api/quick-whitelist', requireAuth, handleQuickWhitelist);
app.post('/api/quick-whitelist', requireAuth, handleQuickWhitelist);

/** Remove IP from whitelist */
app.delete('/api/whitelist', requireAuth, async (req, res) => {
  let targetIp = req.body?.ip;
  if (!targetIp) {
    targetIp = extractClientIp(req);
  }

  if (!targetIp || !isValidIp(targetIp)) {
    return res.status(400).json({ error: `Invalid or missing IP address: ${targetIp}` });
  }

  try {
    const out = await runScript('remove', targetIp);
    log('info', `IP removed: ${targetIp}`, { user: req.authUserName, output: out });
    res.json({ ok: true, ip: targetIp, action: 'removed', user: req.authUserName, output: out });
  } catch (err) {
    log('error', `Failed to remove IP: ${targetIp}`, { error: err.message });
    res.status(500).json({ error: 'Script execution failed', detail: err.message });
  }
});

/** Get current whitelist */
app.get('/api/whitelist', requireAuth, (_req, res) => {
  try {
    const ips = readWhitelistIps();
    res.json({ ips, total: ips.length });
  } catch (err) {
    res.status(500).json({ error: 'Could not read whitelist', detail: err.message });
  }
});

/** Prune all whitelisted IPs except keepIp (defaults to caller's IP) */
app.post('/api/whitelist/prune', requireAuth, async (req, res) => {
  const keepIp = (req.body?.keepIp || '').toString().trim() || extractClientIp(req);
  if (!keepIp || !isValidIp(keepIp)) {
    return res.status(400).json({ error: `Invalid keepIp: ${keepIp}` });
  }
  try {
    const existing = readWhitelistIps();
    const toRemove = existing.filter(ip => ip !== keepIp);
    let removedCount = 0;

    for (const ip of toRemove) {
      try {
        await runScript('remove', ip);
        removedCount++;
      } catch (err) {
        log('warn', `Prune failed for ${ip}`, { error: err.message });
      }
    }

    if (!existing.includes(keepIp)) {
      await runScript('add', keepIp);
    }

    const updated = readWhitelistIps();
    log('info', `Whitelist pruned, kept ${keepIp}`, { removedCount, user: req.authUserName });
    res.json({ ok: true, kept: keepIp, removedCount, ips: updated, total: updated.length });
  } catch (err) {
    log('error', 'Failed to prune whitelist', { error: err.message });
    res.status(500).json({ error: 'Prune failed', detail: err.message });
  }
});

/** Diagnostics: GOST ports reachability + current IP whitelist membership + rules count */
app.get('/api/diagnostics', requireAuth, async (req, res) => {
  try {
    const ip = extractClientIp(req);
    const ips = readWhitelistIps();
    const isWhitelisted = Boolean(ip && ips.includes(ip));
    const [httpOk, httpsOk, socks5Ok] = await Promise.all([
      probeLocalTcpPort(AVAILABLE_PORTS.http),
      probeLocalTcpPort(AVAILABLE_PORTS.https),
      probeLocalTcpPort(AVAILABLE_PORTS.socks5),
    ]);
    const rules = loadUserRules(req.authToken);
    const domainCount = collectRoutedDomains(rules).length;

    res.json({
      ok: true,
      ip,
      isWhitelisted,
      whitelistTotal: ips.length,
      gost: { http: httpOk, https: httpsOk, socks5: socks5Ok },
      pacReady: true,
      domainCount,
      proxyMode: rules.proxyMode,
    });
  } catch (err) {
    res.status(500).json({ error: 'Diagnostics failed', detail: err.message });
  }
});

/** Lightweight VPS & GOST v3 server metrics (CPU, RAM, GOST uptime, nftables count) */
app.get('/api/metrics', requireAuth, async (_req, res) => {
  try {
    const cpus = os.cpus()?.length || 1;
    const load1 = os.loadavg()[0] || 0;
    const cpuPercent = Math.min(100, Math.round((load1 / cpus) * 100));

    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = Math.max(0, totalMem - freeMem);
    const memTotalMb = Math.round(totalMem / (1024 * 1024));
    const memUsedMb = Math.round(usedMem / (1024 * 1024));
    const memPercent = totalMem > 0 ? Math.round((usedMem / totalMem) * 100) : 0;

    const [gostSvc, httpOk, httpsOk, socks5Ok] = await Promise.all([
      getSystemdServiceStatus('gost'),
      probeLocalTcpPort(AVAILABLE_PORTS.http),
      probeLocalTcpPort(AVAILABLE_PORTS.https),
      probeLocalTcpPort(AVAILABLE_PORTS.socks5),
    ]);

    const whitelistCount = readWhitelistIps().length;

    res.json({
      ok: true,
      cpuPercent,
      cpuCores: cpus,
      load1: Number(load1.toFixed(2)),
      memUsedMb,
      memTotalMb,
      memPercent,
      serverUptimeSec: Math.floor(os.uptime()),
      gost: {
        active: gostSvc.active !== null ? gostSvc.active : (httpOk || httpsOk || socks5Ok),
        uptimeSec: gostSvc.uptimeSec,
        ports: { http: httpOk, https: httpsOk, socks5: socks5Ok },
      },
      whitelistCount,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({ error: 'Metrics failed', detail: err.message });
  }
});

/** iOS Wi-Fi + PAC .mobileconfig generator */
app.get('/api/wifi-pac-profile/:token.mobileconfig', (req, res) => {
  const token = String(req.params.token || '').trim();
  if (!isTokenValid(token)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const ssid = String(req.query?.ssid || '').trim();
  if (!ssid || ssid.length > 64) {
    return res.status(400).json({ error: 'Missing or invalid Wi-Fi SSID (?ssid=...)' });
  }
  const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'https').toString().split(',')[0].trim();
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();
  const pacUrl = `${proto}://${host}/pac/${encodeURIComponent(token)}.pac`;
  const xml = generateWifiPacMobileconfig(ssid, pacUrl);

  res.setHeader('Content-Type', 'application/x-apple-aspen-config; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="proxy-router-wifi-${ssid.replace(/[^a-zA-Z0-9_-]/g, '_')}.mobileconfig"`);
  res.send(xml);
});

/** Get per-token routing rules */
app.get('/api/rules', requireAuth, (req, res) => {
  const rules = loadUserRules(req.authToken);
  res.json({ ok: true, rules, user: req.authUserName });
});

/** Save per-token routing rules */
app.put('/api/rules', requireAuth, (req, res) => {
  try {
    const saved = saveUserRules(req.authToken, req.body || {});
    log('info', 'Routing rules updated', {
      user: req.authUserName,
      mode: saved.proxyMode,
      presets: saved.enabledPresetIds.length,
      custom: saved.customDomains.length,
    });
    res.json({ ok: true, rules: saved });
  } catch (err) {
    log('error', 'Failed to save rules', { error: err.message });
    res.status(500).json({ error: 'Failed to save routing rules', detail: err.message });
  }
});

/** Dynamic PAC file for iOS Wi-Fi */
app.get('/pac/:token.pac', (req, res) => {
  const token = String(req.params.token || '').trim();
  if (!isTokenValid(token)) {
    return res.status(401).type('text/plain').send('// Unauthorized: invalid PAC token\n');
  }
  const rules = loadUserRules(token);
  const host = resolveProxyHost(req, rules);
  const pac = generatePacScript(host, rules);

  res.setHeader('Content-Type', 'application/x-ns-proxy-autoconfig; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.send(pac);
});

/** Stash / Clash YAML subscription */
app.get('/sub/clash/:token', (req, res) => {
  const token = String(req.params.token || '').trim().replace(/\.ya?ml$/i, '');
  if (!isTokenValid(token)) {
    return res.status(401).type('text/plain').send('# Unauthorized\n');
  }
  const rules = loadUserRules(token);
  const host = resolveProxyHost(req, rules);
  const yaml = generateClashYaml(host, rules);
  const isDl = req.query.download === '1';

  res.setHeader('Content-Type', isDl ? 'application/octet-stream' : 'text/yaml; charset=utf-8');
  res.setHeader('Content-Disposition', `${isDl ? 'attachment' : 'inline'}; filename="proxy-router-clash.yaml"`);
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.send(yaml);
});

/** Sing-box JSON profile */
app.get('/sub/singbox/:token', (req, res) => {
  const token = String(req.params.token || '').trim().replace(/\.json$/i, '');
  if (!isTokenValid(token)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const rules = loadUserRules(token);
  const host = resolveProxyHost(req, rules);
  const cfg = generateSingboxJson(host, rules);
  const isDl = req.query.download === '1';

  res.setHeader('Content-Type', isDl ? 'application/octet-stream' : 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `${isDl ? 'attachment' : 'inline'}; filename="proxy-router-singbox.json"`);
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.send(JSON.stringify(cfg, null, 2));
});

/** Shadowrocket .conf rules profile */
app.get('/sub/shadowrocket/:token', (req, res) => {
  const token = String(req.params.token || '').trim().replace(/\.conf$/i, '');
  if (!isTokenValid(token)) {
    return res.status(401).type('text/plain').send('# Unauthorized\n');
  }
  const rules = loadUserRules(token);
  const host = resolveProxyHost(req, rules);
  const conf = generateShadowrocketConf(host, rules);
  const isDl = req.query.download === '1';

  res.setHeader('Content-Type', isDl ? 'application/octet-stream' : 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `${isDl ? 'attachment' : 'inline'}; filename="proxy-router-shadowrocket.conf"`);
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.send(conf);
});

/** iOS DoH .mobileconfig generator */
app.get('/api/dns-profile/:provider.mobileconfig', (req, res) => {
  const provider = String(req.params.provider || '').toLowerCase().trim();
  const xml = generateDohMobileconfig(provider);
  if (!xml) {
    return res.status(404).json({ error: 'Unknown DNS provider. Available: cloudflare, adguard, google, quad9' });
  }
  res.setHeader('Content-Type', 'application/x-apple-aspen-config; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="proxy-router-dns-${provider}.mobileconfig"`);
  res.send(xml);
});

// ── Static PWA Hosting (if built) ────────────────────────────────────────────
const hasPwaBuild = fs.existsSync(path.join(PWA_DIST_DIR, 'index.html'));
if (hasPwaBuild) {
  app.use(express.static(PWA_DIST_DIR, {
    maxAge: '1h',
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('sw.js') || filePath.endsWith('manifest.webmanifest') || filePath.endsWith('index.html')) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      }
    },
  }));
}

/** Root JSON welcome when no PWA build is present */
app.get('/', (req, res) => {
  if (hasPwaBuild) {
    return res.sendFile(path.join(PWA_DIST_DIR, 'index.html'));
  }
  res.json({
    ok: true,
    service: 'Proxy Router Whitelist & iOS PWA API',
    engine: 'gost-v3-nftables',
    endpoints: {
      health: 'GET /health',
      status: 'GET /api/status',
      myIp: 'GET /api/my-ip',
      whitelist: 'GET, POST, DELETE /api/whitelist',
      quickWhitelist: 'GET /api/quick-whitelist?token=...',
      rules: 'GET, PUT /api/rules',
      pac: 'GET /pac/:token.pac',
      subscriptions: 'GET /sub/{clash|singbox|shadowrocket}/:token',
      dnsProfile: 'GET /api/dns-profile/{cloudflare|adguard|google|quad9}.mobileconfig',
    },
  });
});

// SPA fallback for client-side routes (only when PWA is built and route is not an API/PAC/sub path)
app.use((req, res, next) => {
  if (
    hasPwaBuild &&
    req.method === 'GET' &&
    !req.path.startsWith('/api/') &&
    !req.path.startsWith('/pac/') &&
    !req.path.startsWith('/sub/') &&
    req.accepts('html')
  ) {
    return res.sendFile(path.join(PWA_DIST_DIR, 'index.html'));
  }
  next();
});

app.use((_req, res) => res.status(404).json({ error: 'Not found' }));

app.use((err, _req, res, _next) => {
  log('error', 'Unhandled error', { error: err.message });
  res.status(500).json({ error: 'Internal server error' });
});

if (require.main === module) {
  app.listen(PORT, '0.0.0.0', () => {
    log('info', `Proxy Router API & PWA Server started`, {
      port: PORT,
      hasPwaBuild,
      pwaDir: hasPwaBuild ? PWA_DIST_DIR : null,
    });
  });
}

module.exports = {
  app,
  generatePacScript,
  generateClashYaml,
  generateSingboxJson,
  generateShadowrocketConf,
  generateDohMobileconfig,
};
