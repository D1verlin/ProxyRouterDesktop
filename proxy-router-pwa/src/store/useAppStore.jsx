/**
 * useAppStore — Global State for Proxy Router iPhone PWA
 * Persisted to localStorage and synchronized with VPS /api/rules.
 */

import { createContext, useContext, useReducer, useCallback, useEffect, useRef, useState } from 'react';
import { translations } from '../i18n/translations';
import { saveServerRules, fetchServerRules, PROTOCOL_PORTS } from '../services/api';

const STORAGE_KEY = 'proxy_router_pwa_v1';

export const DEFAULT_PRESET_SITES = [
  {
    id: 'gemini',
    label: 'Google Gemini',
    category: 'Google AI',
    desc: 'Gemini Web Client & App',
    host: 'gemini.google.com',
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
    enabled: true,
  },
  {
    id: 'notebooklm',
    label: 'Google NotebookLM',
    category: 'Google AI',
    desc: 'Gemini Notebook & Research Assistant',
    host: 'notebook.google',
    hosts: ['notebook.google', 'notebooklm.google', 'notebook.google.com', 'notebooklm.google.com'],
    enabled: true,
  },
  {
    id: 'aistudio',
    label: 'Google AI Studio',
    category: 'Google AI',
    desc: 'Developer Studio & Generative API',
    host: 'aistudio.google.com',
    hosts: ['aistudio.google.com', 'ai.google.dev', 'makersuite.google.com', 'generativelanguage.googleapis.com'],
    enabled: true,
  },
  {
    id: 'antigravity',
    label: 'Antigravity & DeepMind',
    category: 'Google AI',
    desc: 'Antigravity & DeepMind Research APIs',
    host: 'antigravity.google',
    hosts: ['antigravity.google', 'deepmind.google', 'deepmind.com'],
    enabled: true,
  },
  {
    id: 'stitch',
    label: 'Google Stitch',
    category: 'Google AI',
    desc: 'Google Stitch AI Workspace',
    host: 'stitch.withgoogle.com',
    hosts: ['stitch.withgoogle.com'],
    enabled: true,
  },
  {
    id: 'chatgpt',
    label: 'ChatGPT Web & App',
    category: 'OpenAI',
    desc: 'ChatGPT UI, Auth & CDN assets',
    host: 'chatgpt.com',
    hosts: ['chatgpt.com', 'chat.openai.com', 'oaistatic.com', 'oaiusercontent.com', 'openai.com'],
    enabled: true,
  },
  {
    id: 'openai_api',
    label: 'OpenAI API',
    category: 'OpenAI',
    desc: 'OpenAI Platform & Inference APIs',
    host: 'api.openai.com',
    hosts: ['api.openai.com', 'platform.openai.com', 'openai.com'],
    enabled: true,
  },
  {
    id: 'claude_web',
    label: 'Claude Web & App',
    category: 'Anthropic',
    desc: 'Claude AI Assistant Interface',
    host: 'claude.ai',
    hosts: ['claude.ai', 'anthropic.com', 'claudeusercontent.com'],
    enabled: true,
  },
  {
    id: 'anthropic_api',
    label: 'Anthropic API',
    category: 'Anthropic',
    desc: 'Anthropic Claude Models API',
    host: 'api.anthropic.com',
    hosts: ['api.anthropic.com', '*.anthropic.com'],
    enabled: true,
  },
  {
    id: 'deepl',
    label: 'DeepL Translator',
    category: 'Inference',
    desc: 'DeepL Neural Translation & API',
    host: 'deepl.com',
    hosts: ['deepl.com', 'api.deepl.com', 'linguee.com'],
    enabled: true,
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    category: 'Inference',
    desc: 'Universal AI Model Routing API',
    host: 'openrouter.ai',
    hosts: ['openrouter.ai'],
    enabled: false,
  },
  {
    id: 'groq',
    label: 'Groq Cloud LPU',
    category: 'Inference',
    desc: 'Ultra-fast LPU Inference API',
    host: 'groq.com',
    hosts: ['groq.com', 'api.groq.com'],
    enabled: false,
  },
  {
    id: 'perplexity',
    label: 'Perplexity AI',
    category: 'Inference',
    desc: 'Perplexity Search & Citations',
    host: 'perplexity.ai',
    hosts: ['perplexity.ai'],
    enabled: false,
  },
  {
    id: 'huggingface',
    label: 'Hugging Face',
    category: 'Inference',
    desc: 'Hugging Face Hub & Inference',
    host: 'huggingface.co',
    hosts: ['huggingface.co', 'api-inference.huggingface.co'],
    enabled: false,
  },
  {
    id: 'midjourney',
    label: 'Midjourney',
    category: 'Generative',
    desc: 'Midjourney Web App & Generation',
    host: 'midjourney.com',
    hosts: ['midjourney.com'],
    enabled: false,
  },
];

function loadInitialState() {
  const base = {
    isAuthorized: false,
    publicIp: null,
    vpsLatency: null,
    vpsOnline: null,
    diagnostics: null,
    autoWhitelistOnOpen: true,
    proxyMode: 'split', // 'split' | 'global'
    presetSites: DEFAULT_PRESET_SITES,
    customDomains: [],
    rulesSyncStatus: 'idle', // 'idle' | 'syncing' | 'synced' | 'error'
    serverConfig: {
      apiUrl: '', // Empty => same-origin (window.location.origin)
      authToken: '',
      proxyHost: '',
      proxyProtocol: 'http',
      proxyPort: 3128,
    },
    language: 'ru',
    theme: 'dark-monolith', // 'dark-monolith' | 'vela'
    logs: [],
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const saved = JSON.parse(raw);

    const enabledMap = new Map((saved.presetSites || []).map(s => [s.id, Boolean(s.enabled)]));
    const mergedPresets = DEFAULT_PRESET_SITES.map(p => ({
      ...p,
      enabled: enabledMap.has(p.id) ? enabledMap.get(p.id) : p.enabled,
    }));

    return {
      ...base,
      autoWhitelistOnOpen: saved.autoWhitelistOnOpen !== undefined ? Boolean(saved.autoWhitelistOnOpen) : true,
      proxyMode: saved.proxyMode === 'global' ? 'global' : 'split',
      presetSites: mergedPresets,
      customDomains: Array.isArray(saved.customDomains) ? saved.customDomains : [],
      serverConfig: { ...base.serverConfig, ...(saved.serverConfig || {}) },
      language: saved.language === 'en' ? 'en' : 'ru',
      theme: saved.theme === 'vela' ? 'vela' : 'dark-monolith',
      logs: Array.isArray(saved.logs) ? saved.logs.slice(0, 120) : [],
    };
  } catch {
    return base;
  }
}

function reducer(state, action) {
  switch (action.type) {
    case 'SET_AUTHORIZED':
      return { ...state, isAuthorized: Boolean(action.payload) };
    case 'SET_PUBLIC_IP':
      return { ...state, publicIp: action.payload };
    case 'SET_VPS_HEALTH':
      return {
        ...state,
        vpsOnline: action.payload.online,
        vpsLatency: action.payload.latencyMs ?? state.vpsLatency,
      };
    case 'SET_DIAGNOSTICS':
      return {
        ...state,
        diagnostics: action.payload,
        isAuthorized: action.payload?.isWhitelisted ?? state.isAuthorized,
        publicIp: action.payload?.ip || state.publicIp,
      };
    case 'SET_AUTO_WHITELIST':
      return { ...state, autoWhitelistOnOpen: Boolean(action.payload) };
    case 'SET_PROXY_MODE':
      return { ...state, proxyMode: action.payload === 'global' ? 'global' : 'split' };
    case 'TOGGLE_PRESET_SITE':
      return {
        ...state,
        presetSites: state.presetSites.map(s =>
          s.id === action.payload ? { ...s, enabled: !s.enabled } : s
        ),
      };
    case 'ADD_CUSTOM_DOMAIN': {
      const clean = String(action.payload || '')
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, '')
        .replace(/\/.*$/, '')
        .replace(/^\*\./, '');
      if (!clean || state.customDomains.includes(clean)) return state;
      return { ...state, customDomains: [clean, ...state.customDomains] };
    }
    case 'REMOVE_CUSTOM_DOMAIN':
      return {
        ...state,
        customDomains: state.customDomains.filter(d => d !== action.payload),
      };
    case 'APPLY_SERVER_RULES': {
      const r = action.payload || {};
      const enabledSet = new Set(r.enabledPresetIds || []);
      return {
        ...state,
        proxyMode: r.proxyMode === 'global' ? 'global' : 'split',
        presetSites: state.presetSites.map(s => ({
          ...s,
          enabled: Array.isArray(r.enabledPresetIds) ? enabledSet.has(s.id) : s.enabled,
        })),
        customDomains: Array.isArray(r.customDomains) ? r.customDomains : state.customDomains,
        serverConfig: {
          ...state.serverConfig,
          proxyProtocol: r.protocol || state.serverConfig.proxyProtocol,
          proxyPort: r.proxyPort || state.serverConfig.proxyPort,
          proxyHost: r.proxyHost ?? state.serverConfig.proxyHost,
        },
        rulesSyncStatus: 'synced',
      };
    }
    case 'SET_RULES_SYNC_STATUS':
      return { ...state, rulesSyncStatus: action.payload };
    case 'UPDATE_SERVER_CONFIG': {
      const nextCfg = { ...state.serverConfig, ...action.payload };
      if (action.payload.proxyProtocol && !action.payload.proxyPort) {
        nextCfg.proxyPort = PROTOCOL_PORTS[action.payload.proxyProtocol] || 3128;
      }
      return { ...state, serverConfig: nextCfg };
    }
    case 'SET_THEME':
      return { ...state, theme: action.payload === 'vela' ? 'vela' : 'dark-monolith' };
    case 'SET_LANGUAGE':
      return { ...state, language: action.payload === 'en' ? 'en' : 'ru' };
    case 'ADD_LOG': {
      const entry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ts: new Date().toISOString(),
        category: action.payload.category || 'APP',
        level: action.payload.level || 'info',
        msg: action.payload.msg || '',
      };
      return { ...state, logs: [entry, ...state.logs].slice(0, 120) };
    }
    case 'CLEAR_LOGS':
      return { ...state, logs: [] };
    case 'IMPORT_SETTINGS': {
      const data = action.payload || {};
      const nextServer = { ...state.serverConfig };
      const src = data.serverConfig || data.server || data;

      const rawApiUrl = (src.apiUrl || '').trim();
      const rawToken = (src.authToken || src.token || '').trim();
      let rawHost = (src.proxyHost || src.host || '').trim();

      if (!rawHost && rawApiUrl) {
        try {
          rawHost = new URL(rawApiUrl).hostname;
        } catch { /* ignore */ }
      }
      if (rawHost && rawHost.includes('your-server')) rawHost = '';

      if (rawToken) nextServer.authToken = rawToken;
      if (rawHost) nextServer.proxyHost = rawHost;

      // On HTTPS PWA, avoid overwriting same-origin HTTPS API with plain http://IP:1135 (Mixed Content)
      const isHttpsPage = typeof window !== 'undefined' && window.location.protocol === 'https:';
      if (rawApiUrl && !rawApiUrl.includes('your-server')) {
        if (isHttpsPage && rawApiUrl.startsWith('http://')) {
          nextServer.apiUrl = '';
        } else {
          nextServer.apiUrl = rawApiUrl;
        }
      }

      const proto = src.proxyProtocol || src.protocol;
      if (proto && ['http', 'https', 'socks5'].includes(proto)) {
        nextServer.proxyProtocol = proto;
        nextServer.proxyPort = Number(src.proxyPort || src.port) || PROTOCOL_PORTS[proto] || 3128;
      } else if (src.proxyPort || src.port) {
        nextServer.proxyPort = Number(src.proxyPort || src.port) || nextServer.proxyPort;
      }

      return {
        ...state,
        serverConfig: nextServer,
        proxyMode: data.proxyMode === 'global' ? 'global' : state.proxyMode,
        customDomains: Array.isArray(data.customDomains) ? data.customDomains : state.customDomains,
        theme: data.theme === 'vela' ? 'vela' : state.theme,
        language: data.language === 'en' ? 'en' : state.language,
      };
    }
    default:
      return state;
  }
}

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, null, loadInitialState);
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);
  const skipNextSyncRef = useRef(true);
  const syncTimerRef = useRef(null);

  const showToast = useCallback((msg, type = 'success') => {
    clearTimeout(toastTimerRef.current);
    setToast({ msg, type });
    toastTimerRef.current = setTimeout(() => setToast(null), 2400);
  }, []);

  // Persist to localStorage
  useEffect(() => {
    try {
      const toSave = {
        autoWhitelistOnOpen: state.autoWhitelistOnOpen,
        proxyMode: state.proxyMode,
        presetSites: state.presetSites.map(s => ({ id: s.id, enabled: s.enabled })),
        customDomains: state.customDomains,
        serverConfig: state.serverConfig,
        language: state.language,
        theme: state.theme,
        logs: state.logs,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
    } catch { /* quota exceeded */ }
  }, [
    state.autoWhitelistOnOpen,
    state.proxyMode,
    state.presetSites,
    state.customDomains,
    state.serverConfig,
    state.language,
    state.theme,
    state.logs,
  ]);

  // Apply theme attribute & iOS status bar theme-color
  useEffect(() => {
    const root = document.documentElement;
    const meta = document.getElementById('meta-theme-color');
    if (state.theme === 'vela') {
      root.setAttribute('data-theme', 'vela');
      if (meta) meta.setAttribute('content', '#FBF6EF');
    } else {
      root.removeAttribute('data-theme');
      if (meta) meta.setAttribute('content', '#121212');
    }
  }, [state.theme]);

  // Pull rules from server on token mount/change
  useEffect(() => {
    const token = state.serverConfig.authToken?.trim();
    if (!token) return;
    let cancelled = false;
    fetchServerRules(state.serverConfig.apiUrl, token)
      .then((res) => {
        if (!cancelled && res?.rules) {
          skipNextSyncRef.current = true;
          dispatch({ type: 'APPLY_SERVER_RULES', payload: res.rules });
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [state.serverConfig.apiUrl, state.serverConfig.authToken]);

  // Auto-sync rules to VPS whenever user changes sites/domains/mode/protocol
  useEffect(() => {
    if (skipNextSyncRef.current) {
      skipNextSyncRef.current = false;
      return;
    }
    const token = state.serverConfig.authToken?.trim();
    if (!token) return;

    clearTimeout(syncTimerRef.current);
    dispatch({ type: 'SET_RULES_SYNC_STATUS', payload: 'syncing' });

    syncTimerRef.current = setTimeout(async () => {
      try {
        await saveServerRules(state.serverConfig.apiUrl, token, {
          proxyMode: state.proxyMode,
          protocol: state.serverConfig.proxyProtocol,
          proxyPort: state.serverConfig.proxyPort,
          proxyHost: state.serverConfig.proxyHost,
          enabledPresetIds: state.presetSites.filter(s => s.enabled).map(s => s.id),
          customDomains: state.customDomains,
        });
        dispatch({ type: 'SET_RULES_SYNC_STATUS', payload: 'synced' });
        dispatch({
          type: 'ADD_LOG',
          payload: { category: 'SYNC', level: 'info', msg: 'Routing rules synced to VPS PAC & subscriptions' },
        });
      } catch (err) {
        dispatch({ type: 'SET_RULES_SYNC_STATUS', payload: 'error' });
        dispatch({
          type: 'ADD_LOG',
          payload: { category: 'SYNC', level: 'error', msg: `Rules sync failed: ${err.message}` },
        });
      }
    }, 450);

    return () => clearTimeout(syncTimerRef.current);
  }, [
    state.autoWhitelistOnOpen,
    state.proxyMode,
    state.presetSites,
    state.customDomains,
    state.serverConfig.proxyProtocol,
    state.serverConfig.proxyPort,
    state.serverConfig.proxyHost,
    state.serverConfig.apiUrl,
    state.serverConfig.authToken,
  ]);

  const t = useCallback(
    (key, fallback = '') => {
      const dict = translations[state.language] || translations.ru;
      const parts = key.split('.');
      let cur = dict;
      for (const p of parts) {
        if (cur && Object.prototype.hasOwnProperty.call(cur, p)) {
          cur = cur[p];
        } else {
          return fallback || key;
        }
      }
      return typeof cur === 'string' ? cur : (fallback || key);
    },
    [state.language]
  );

  return (
    <AppContext.Provider value={{ state, dispatch, t, toast, showToast }}>
      {children}
    </AppContext.Provider>
  );
}

export function useAppStore() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppStore must be used inside AppProvider');
  return ctx;
}
