/**
 * Settings page — server API URL, auth token, PAC server port,
 * Language selector (EN / RU), Windows Autostart toggle (Silent in Tray),
 * and Profile Transfer (Export / Import via Drag & Drop or key).
 */

import { useState, useRef, useEffect } from 'react';
import {
  Eye,
  EyeOff,
  Save,
  Share2,
  Download,
  Upload,
  Copy,
  Check,
  FileText,
  AlertCircle,
  CheckCircle2,
  Info,
  RefreshCw,
  ExternalLink,
  Sliders,
  Radio,
  Palette,
  Layers,
  Sparkles,
  Gem,
  Globe,
  Zap,
  Terminal,
} from 'lucide-react';
import AnimatedSlider from '../components/AnimatedSlider';
import {
  useAppStore,
  getDefaultPortForProtocol,
  getEffectiveApiUrl,
  getEffectiveAuthToken,
  getEffectiveProxyHost,
  getEffectiveProxyProtocol,
  getEffectiveProxyPort,
} from '../store/useAppStore';
import { useTauri } from '../hooks/useTauri';
import { clayIcons } from '../assets/clayIcons';
import ClayIcon from '../components/ClayIcon';
import VpsMetricsCard from '../components/VpsMetricsCard';
import { APP_ICONS } from '../assets/appIconsRegistry';
import styles from './Settings.module.css';

const CURRENT_VERSION = '1.0.27';
const GITHUB_REPO = 'D1verlin/ProxyRouterDesktop';
const GITHUB_REPO_URL = 'https://github.com/D1verlin/ProxyRouterDesktop';
const GITHUB_RELEASES_URL = 'https://github.com/D1verlin/ProxyRouterDesktop/releases';

function isNewerVersion(remote, current) {
  const cleanRemote = (remote || '').replace(/^v/, '').split('.').map(Number);
  const cleanCurrent = (current || '').replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const r = cleanRemote[i] || 0;
    const c = cleanCurrent[i] || 0;
    if (r > c) return true;
    if (r < c) return false;
  }
  return false;
}

const openExternalLink = async (url) => {
  try {
    const { openUrl } = await import('@tauri-apps/plugin-opener');
    await openUrl(url);
  } catch {
    window.open(url, '_blank');
  }
};

export default function Settings() {
  const { state, dispatch, t } = useAppStore();
  const { serverConfig, language, autostart, terminalProxyActive, isActive, customization } = state;
  const isVela = customization?.theme === 'vela';
  const {
    getAutostartStatus,
    setAutostart,
    setTerminalEnvProxy,
    apiWhitelistRequest,
    testUpstreamProxy,
    setAppIcon,
    setProxyMode,
    updateTrayIcon,
  } = useTauri();

  const [form, setForm] = useState({ ...serverConfig });
  const [showToken, setShowToken] = useState(false);
  const [saved, setSaved] = useState(false);
  const [testingConnection, setTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState(null);

  // Profile import/export states
  const [importText, setImportText] = useState('');
  const [notice, setNotice] = useState(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef(null);

  // Sync autostart status from registry on mount
  useEffect(() => {
    getAutostartStatus()
      .then((status) => {
        dispatch({ type: 'SET_AUTOSTART', payload: Boolean(status) });
      })
      .catch(() => {});
  }, [getAutostartStatus, dispatch]);

  // Update checker states
  const [updateState, setUpdateState] = useState({
    status: 'idle', // 'idle' | 'checking' | 'latest' | 'available' | 'error'
    remoteVersion: null,
    releaseUrl: GITHUB_RELEASES_URL,
    releaseName: '',
    message: '',
    checkedAt: null,
  });

  const handleProxyModeChange = async (mode) => {
    if (state.proxyMode === mode) return;
    try {
      await setProxyMode(mode);
      dispatch({ type: 'SET_PROXY_MODE', payload: mode });
      updateTrayIcon(state.isActive, state.customization?.appIcon).catch(() => {});
      dispatch({
        type: 'ADD_LOG_ENTRY',
        payload: {
          category: 'ROUTE',
          level: 'info',
          msg: `Routing mode switched to: ${mode === 'global' ? 'ALL TRAFFIC (GLOBAL)' : 'SPLIT TUNNELING (RULES)'}`,
        },
      });
    } catch (err) {
      console.error('[Settings] Failed to set proxy mode:', err);
    }
  };

  const handleToggleAutostart = async () => {
    const nextVal = !autostart;
    try {
      await setAutostart(nextVal);
      dispatch({ type: 'SET_AUTOSTART', payload: nextVal });
      dispatch({
        type: 'ADD_LOG_ENTRY',
        payload: {
          category: 'SYS',
          level: 'info',
          msg: nextVal
            ? 'Windows autostart enabled (runs silently in tray)'
            : 'Windows autostart disabled',
        },
      });
      setNotice({
        type: 'success',
        text: nextVal
          ? 'Autostart on boot enabled (silent in tray)'
          : 'Autostart on boot disabled',
      });
      setTimeout(() => setNotice(null), 3000);
    } catch (err) {
      setNotice({
        type: 'error',
        text: `Failed to configure autostart: ${err}`,
      });
    }
  };

  const handleToggleEnvProxy = async () => {
    const nextVal = !terminalProxyActive;
    try {
      if (isActive) {
        if (nextVal) {
          await setTerminalEnvProxy('http://127.0.0.1:8183', true);
        } else {
          await setTerminalEnvProxy(null, false);
        }
      }
      dispatch({ type: 'SET_TERMINAL_PROXY', payload: nextVal });
      dispatch({
        type: 'ADD_LOG_ENTRY',
        payload: {
          category: 'SYS',
          level: 'info',
          msg: nextVal
            ? 'Windows environment variables enabled (HTTP_PROXY / HTTPS_PROXY)'
            : 'Windows environment variables disabled and cleared',
        },
      });
      setNotice({
        type: 'success',
        text: nextVal
          ? (language === 'ru'
              ? 'Глобальные переменные среды активированы (HTTP_PROXY, HTTPS_PROXY)'
              : 'Global environment variables enabled (HTTP_PROXY, HTTPS_PROXY)')
          : (language === 'ru'
              ? 'Глобальные переменные среды отключены и очищены'
              : 'Global environment variables disabled and cleared'),
      });
      setTimeout(() => setNotice(null), 3000);
    } catch (err) {
      setNotice({
        type: 'error',
        text: `Failed to configure environment variables: ${err}`,
      });
    }
  };

  const handleCheckUpdate = async () => {
    setUpdateState((prev) => ({ ...prev, status: 'checking', message: '' }));
    try {
      const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
        headers: {
          Accept: 'application/vnd.github.v3+json',
        },
      });

      const now = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      if (res.status === 404) {
        setUpdateState({
          status: 'latest',
          remoteVersion: null,
          releaseUrl: GITHUB_RELEASES_URL,
          releaseName: '',
          message: `${t('settings.latestVersion', 'You are using the latest version')} (v${CURRENT_VERSION})`,
          checkedAt: now,
        });
        return;
      }

      if (!res.ok) {
        throw new Error(`GitHub API error: HTTP ${res.status}`);
      }

      const data = await res.json();
      const tag = data.tag_name || '';
      const isNewer = isNewerVersion(tag, CURRENT_VERSION);

      if (isNewer) {
        setUpdateState({
          status: 'available',
          remoteVersion: tag,
          releaseUrl: data.html_url || GITHUB_RELEASES_URL,
          releaseName: data.name || tag,
          message: `${t('settings.updateAvailable', 'Update available')}: ${tag}`,
          checkedAt: now,
        });
      } else {
        setUpdateState({
          status: 'latest',
          remoteVersion: tag,
          releaseUrl: data.html_url || GITHUB_RELEASES_URL,
          releaseName: data.name || tag,
          message: `${t('settings.latestVersion', 'You are using the latest version')} (v${CURRENT_VERSION})`,
          checkedAt: now,
        });
      }
    } catch (err) {
      const now = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setUpdateState({
        status: 'error',
        remoteVersion: null,
        releaseUrl: GITHUB_RELEASES_URL,
        releaseName: '',
        message: err.message || t('settings.errorUpdates', 'Failed to check updates'),
        checkedAt: now,
      });
    }
  };

  const handleChange = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const handleProtocolChange = (nextProto) => {
    setForm((f) => {
      const prevProto = f.proxyProtocol || 'http';
      const prevDefault = getDefaultPortForProtocol(prevProto);
      const nextDefault = getDefaultPortForProtocol(nextProto);
      const shouldUpdatePort = !f.proxyPort || f.proxyPort === prevDefault;
      return {
        ...f,
        proxyProtocol: nextProto,
        proxyPort: shouldUpdatePort ? nextDefault : f.proxyPort,
      };
    });
  };

  const handleTestConnection = async () => {
    setTestingConnection(true);
    setTestResult(null);
    const targetUrl = getEffectiveApiUrl(form);
    const targetToken = getEffectiveAuthToken(form);
    const proxyHost = getEffectiveProxyHost(form);
    const proxyPort = getEffectiveProxyPort(form);
    const proxyProto = getEffectiveProxyProtocol(form);

    try {
      // 1. Whitelist API authorization check
      const data = await apiWhitelistRequest(
        `${targetUrl}/api/whitelist`,
        'GET',
        targetToken
      );
      const count = Array.isArray(data?.ips) ? data.ips.length : 0;

      // 2. Upstream proxy handshake & latency check
      let proxyStatus = null;
      try {
        proxyStatus = await testUpstreamProxy(proxyHost, proxyPort, proxyProto);
      } catch (e) {
        proxyStatus = { ok: false, error: e?.message || String(e) };
      }

      if (proxyStatus && proxyStatus.ok) {
        setTestResult({
          type: 'success',
          text:
            language === 'ru'
              ? `Успешно! API авторизован (${count} IP в вайтлисте). Прокси ${proxyProto.toUpperCase()} :${proxyPort} доступен (${proxyStatus.latency_ms} мс).`
              : `Connected! API authorized (${count} IPs). Proxy ${proxyProto.toUpperCase()} :${proxyPort} reachable (${proxyStatus.latency_ms}ms).`,
        });
      } else {
        const failReason = proxyStatus?.error || 'unreachable';
        setTestResult({
          type: 'error',
          text:
            language === 'ru'
              ? `API вайтлиста: ОК. НО порт прокси ${proxyProto.toUpperCase()} :${proxyPort} недоступен (${failReason}). Рекомендуем переключить протокол на HTTP (:3128) или SOCKS5 (:1080)!`
              : `API whitelist: OK. BUT proxy ${proxyProto.toUpperCase()} :${proxyPort} unreachable (${failReason}). Recommended: switch protocol to HTTP (:3128) or SOCKS5 (:1080)!`,
        });
      }
    } catch (err) {
      const errMsg = err?.message || (typeof err === 'string' ? err : String(err));
      setTestResult({
        type: 'error',
        text:
          language === 'ru'
            ? `Ошибка подключения к API: ${errMsg}`
            : `API connection failed: ${errMsg}`,
      });
    } finally {
      setTestingConnection(false);
    }
  };

  const handleSave = () => {
    const cleanForm = {
      ...form,
      apiUrl: form.apiUrl ? getEffectiveApiUrl(form) : form.apiUrl,
      authToken: (form.authToken || '').trim().replace(/^Bearer\s+/i, ''),
    };
    setForm(cleanForm);
    dispatch({ type: 'UPDATE_SERVER_CONFIG', payload: cleanForm });
    dispatch({
      type: 'ADD_LOG_ENTRY',
      payload: { category: 'SYS', level: 'info', msg: 'Server configuration updated' },
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  // в”Ђв”Ђ Profile Export в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ
  const getProfileData = () => {
    let host = '127.0.0.1';
    let port = 3128;
    try {
      const u = new URL(form.apiUrl);
      host = u.hostname;
    } catch {}

    return {
      app: 'ProxyRouter',
      version: '1.0.18',
      apiUrl: form.apiUrl,
      authToken: form.authToken,
      proxyHost: host,
      proxyPort: form.proxyPort || port || 3128,
      proxyProtocol: form.proxyProtocol || 'http',
      ignoreTlsErrors: form.ignoreTlsErrors !== false,
      exportedAt: new Date().toISOString(),
    };
  };

  const handleExportCopy = () => {
    const data = getProfileData();
    const encoded = 'pr://' + btoa(unescape(encodeURIComponent(JSON.stringify(data))));
    navigator.clipboard.writeText(encoded);
    setCopiedKey(true);
    setNotice({ type: 'success', text: t('common.copied', 'Copied to clipboard') });
    setTimeout(() => setCopiedKey(false), 2500);
  };

  const handleExportDownload = () => {
    const data = getProfileData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `proxy-router-profile-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setNotice({ type: 'success', text: 'Profile configuration (.json) downloaded' });
  };

  // в”Ђв”Ђ Profile Import Logic в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ
  const applyProfileData = (rawText) => {
    try {
      let jsonStr = rawText.trim();

      if (jsonStr.startsWith('pr://')) {
        const b64 = jsonStr.slice(5);
        jsonStr = decodeURIComponent(escape(atob(b64)));
      }

      const parsed = JSON.parse(jsonStr);

      if (!parsed.apiUrl && !parsed.authToken) {
        throw new Error('Profile must contain at least an apiUrl or authToken');
      }

      const updated = {
        apiUrl: parsed.apiUrl || form.apiUrl,
        authToken: parsed.authToken || form.authToken,
        proxyPort: parsed.proxyPort || form.proxyPort || 3128,
        proxyProtocol: parsed.proxyProtocol || form.proxyProtocol || 'http',
        ignoreTlsErrors: parsed.ignoreTlsErrors !== undefined ? parsed.ignoreTlsErrors : (form.ignoreTlsErrors !== false),
      };

      setForm(updated);
      dispatch({ type: 'UPDATE_SERVER_CONFIG', payload: updated });
      dispatch({
        type: 'ADD_LOG_ENTRY',
        payload: {
          category: 'AUTH',
          level: 'info',
          msg: `Imported profile configuration (${updated.apiUrl})`,
        },
      });

      setNotice({
        type: 'success',
        text: `Profile loaded successfully! API URL: ${updated.apiUrl}`,
      });
      setImportText('');
    } catch (err) {
      setNotice({
        type: 'error',
        text: `Failed to parse profile: ${err.message || 'Invalid format'}`,
      });
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);

    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      const file = files[0];
      try {
        const text = await file.text();
        applyProfileData(text);
      } catch (err) {
        setNotice({ type: 'error', text: `Could not read dropped file: ${err.message}` });
      }
    }
  };

  const handleFileInputChange = async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const text = await file.text();
        applyProfileData(text);
      } catch (err) {
        setNotice({ type: 'error', text: `Could not read file: ${err.message}` });
      }
      e.target.value = '';
    }
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          {isVela && (
            <ClayIcon icon={clayIcons.settings} tint="#D97706" size={42} />
          )}
          <div>
            <h1 className={styles.title}>{t('settings.title', 'Settings & Preferences')}</h1>
            <p className={styles.subtitle}>{t('settings.subtitle', 'Configure proxy credentials, system startup, language, and profile sharing.')}</p>
          </div>
        </div>
      </header>

      {notice && (
        <div
          className={`${styles.noticeBanner} ${
            notice.type === 'error' ? styles.noticeError : styles.noticeSuccess
          }`}
        >
          {notice.type === 'error' ? (
            <AlertCircle size={14} className={styles.noticeIcon} />
          ) : (
            <CheckCircle2 size={14} className={styles.noticeIcon} />
          )}
          <span>{notice.text}</span>
          <button
            type="button"
            className={styles.noticeClose}
            onClick={() => setNotice(null)}
          >
            ×
          </button>
        </div>
      )}

      <div className={styles.form}>
        {/* в”Ђв”Ђ Section 1: General Preferences & Windows Integration в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ */}
        <div className={styles.sectionHeader}>
          <Sliders size={16} />
          <h2 className={styles.sectionTitle}>{t('settings.sectionGeneral', 'General & System Integration')}</h2>
        </div>

        {/* Interface Language */}
        <div className={styles.field}>
          <label className={styles.label}>{t('settings.languageLabel', 'Interface Language')}</label>
          <div className={styles.segmentedControl}>
            <button
              type="button"
              className={`${styles.segmentBtn} ${language === 'en' ? styles.segmentBtnActive : ''}`}
              onClick={() => dispatch({ type: 'SET_LANGUAGE', payload: 'en' })}
            >
              English
            </button>
            <button
              type="button"
              className={`${styles.segmentBtn} ${language === 'ru' ? styles.segmentBtnActive : ''}`}
              onClick={() => dispatch({ type: 'SET_LANGUAGE', payload: 'ru' })}
            >
              Русский
            </button>
          </div>
          <p className={styles.hint}>{t('settings.languageDesc', 'Choose your preferred language for the application.')}</p>
        </div>

        {/* Traffic Routing Mode */}
        <div className={styles.field}>
          <label className={styles.label}>{t('settings.proxyModeLabel', 'Traffic Routing Mode')}</label>
          <div className={styles.segmentedControl}>
            <button
              type="button"
              className={`${styles.segmentBtn} ${state.proxyMode === 'split' ? styles.segmentBtnActive : ''}`}
              onClick={() => handleProxyModeChange('split')}
            >
              <Globe size={14} style={{ marginRight: '6px', verticalAlign: '-2px' }} />
              {t('dashboard.modeSplit', 'Split Tunneling')}
            </button>
            <button
              type="button"
              className={`${styles.segmentBtn} ${state.proxyMode === 'global' ? styles.segmentBtnActive : ''}`}
              onClick={() => handleProxyModeChange('global')}
            >
              <Zap size={14} style={{ marginRight: '6px', verticalAlign: '-2px' }} />
              {t('dashboard.modeGlobal', 'All Traffic (Global)')}
            </button>
          </div>
          <p className={styles.hint}>
            {state.proxyMode === 'global'
              ? t('settings.modeGlobalDesc', 'Complete tunneling: all system applications and browser traffic route through the VPS proxy.')
              : t('settings.modeSplitDesc', 'Split Tunneling: only enabled AI services and custom domain rules route through the proxy; other traffic connects directly.')}
          </p>
        </div>

        {/* Windows Autostart Toggle */}
        <div className={styles.toggleCard}>
          <div className={styles.toggleInfo}>
            <span className={styles.toggleTitle}>{t('settings.autostartLabel', 'Launch on Windows Startup')}</span>
            <span className={styles.toggleDesc}>
              {t(
                'settings.autostartDesc',
                'Automatically start Proxy Router in the system tray when computer boots (runs silently without window).'
              )}
            </span>
          </div>
          <label className={styles.switch}>
            <input
              type="checkbox"
              checked={Boolean(autostart)}
              onChange={handleToggleAutostart}
            />
            <span className={styles.slider} />
          </label>
        </div>

        {/* Windows Environment Variables Toggle */}
        <div className={styles.toggleCard}>
          <div className={styles.toggleInfo}>
            <span className={styles.toggleTitle}>{t('settings.envProxyLabel', 'Global Environment Variables (HTTP_PROXY / HTTPS_PROXY)')}</span>
            <span className={styles.toggleDesc}>
              {t(
                'settings.envProxyDesc',
                'Set HTTP_PROXY, HTTPS_PROXY, and ALL_PROXY in Windows user environment when proxy is active (for CLI, Git, Python, Curl).'
              )}
            </span>
          </div>
          <label className={styles.switch}>
            <input
              type="checkbox"
              checked={Boolean(terminalProxyActive)}
              onChange={handleToggleEnvProxy}
            />
            <span className={styles.slider} />
          </label>
        </div>

        <hr className={styles.separator} />

        {/* в”Ђв”Ђ Section: Customization & Appearance в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ */}
        <div className={styles.sectionHeader}>
          <Palette size={16} />
          <h2 className={styles.sectionTitle}>{t('settings.sectionCustomization', 'Interface Customization & Appearance')}</h2>
        </div>

        {/* Theme Selection: Dark Monolith vs Vela Cream */}
        <div className={styles.field}>
          <label className={styles.label}>{t('settings.themeLabel', 'Interface Theme')}</label>
          <div className={styles.modeSelectorGrid}>
            <button
              type="button"
              className={`${styles.modeCard} ${(customization?.theme || 'dark-monolith') === 'dark-monolith' ? styles.modeCardActive : ''}`}
              onClick={() => dispatch({ type: 'SET_CUSTOMIZATION', payload: { theme: 'dark-monolith' } })}
            >
              <div className={styles.modeCardMain}>
                <div className={styles.modeCardIcon}>
                  <Palette size={17} />
                </div>
                <span className={styles.modeCardTitle}>{t('settings.themeDark', 'Dark Monolith')}</span>
              </div>
              <div className={styles.modeCardRadio}>
                <span className={styles.radioDot} />
              </div>
            </button>

            <button
              type="button"
              className={`${styles.modeCard} ${customization?.theme === 'vela' ? styles.modeCardActive : ''}`}
              onClick={() => dispatch({ type: 'SET_CUSTOMIZATION', payload: { theme: 'vela' } })}
            >
              <div className={styles.modeCardMain}>
                <div className={styles.modeCardIcon}>
                  <Sparkles size={17} />
                </div>
                <span className={styles.modeCardTitle}>{t('settings.themeVela', 'Vela Warm Cream')}</span>
              </div>
              <div className={styles.modeCardRadio}>
                <span className={styles.radioDot} />
              </div>
            </button>
          </div>
          <p className={styles.hint}>{t('settings.themeDesc', 'Choose between Dark Monolith and warm cream Vela.')}</p>
        </div>

        {/* Background Mode & Sliders (Hidden for Vela Theme) */}
        {customization?.theme !== 'vela' && (
          <>
            <div className={styles.field}>
              <label className={styles.label}>{t('settings.bgModeLabel', 'Window Background Mode')}</label>
              <div className={styles.modeSelectorGrid}>
                <button
                  type="button"
                  className={`${styles.modeCard} ${(customization?.bgMode || 'default') === 'default' ? styles.modeCardActive : ''}`}
                  onClick={() => dispatch({ type: 'SET_CUSTOMIZATION', payload: { bgMode: 'default' } })}
                >
                  <div className={styles.modeCardMain}>
                    <div className={styles.modeCardIcon}>
                      <Layers size={17} />
                    </div>
                    <span className={styles.modeCardTitle}>{t('settings.bgModeDefault', 'Solid Monolith')}</span>
                  </div>
                  <div className={styles.modeCardRadio}>
                    <span className={styles.radioDot} />
                  </div>
                </button>

                <button
                  type="button"
                  className={`${styles.modeCard} ${customization?.bgMode === 'acrylic' ? styles.modeCardActive : ''}`}
                  onClick={() => dispatch({ type: 'SET_CUSTOMIZATION', payload: { bgMode: 'acrylic' } })}
                >
                  <div className={styles.modeCardMain}>
                    <div className={styles.modeCardIcon}>
                      <Sparkles size={17} />
                    </div>
                    <span className={styles.modeCardTitle}>{t('settings.bgModeAcrylic', 'Translucent Acrylic')}</span>
                  </div>
                  <div className={styles.modeCardRadio}>
                    <span className={styles.radioDot} />
                  </div>
                </button>

                <button
                  type="button"
                  className={`${styles.modeCard} ${customization?.bgMode === 'mica' ? styles.modeCardActive : ''}`}
                  onClick={() => dispatch({ type: 'SET_CUSTOMIZATION', payload: { bgMode: 'mica' } })}
                >
                  <div className={styles.modeCardMain}>
                    <div className={styles.modeCardIcon}>
                      <Gem size={17} />
                    </div>
                    <span className={styles.modeCardTitle}>{t('settings.bgModeMica', 'Native Mica')}</span>
                  </div>
                  <div className={styles.modeCardRadio}>
                    <span className={styles.radioDot} />
                  </div>
                </button>
              </div>
              <p className={styles.hint}>{t('settings.bgModeDesc', 'Select between the solid dark monolith theme and transparent acrylic glass with real-time blur.')}</p>
            </div>

            {/* Detailed Controls: Animated Sliders & Live Preview (Expands when acrylic mode is active) */}
            {customization?.bgMode === 'acrylic' && (
              <div className={styles.acrylicBox}>
                <AnimatedSlider
                  label={t('settings.opacityLabel', 'Window Opacity')}
                  description={t('settings.opacityDesc', 'Adjust background opacity (lower values make the window more transparent).')}
                  value={customization?.opacity ?? 75}
                  min={20}
                  max={98}
                  step={1}
                  unit="%"
                  presets={[
                    { value: 40, label: t('settings.customizationPresetHigh', 'High (40%)') },
                    { value: 60, label: '60%' },
                    { value: 75, label: t('settings.customizationPresetMed', 'Balanced (75%)') },
                    { value: 90, label: t('settings.customizationPresetDense', 'Dense (90%)') },
                    { value: 98, label: t('settings.customizationPresetMax', 'Opaque (98%)') },
                  ]}
                  onChange={(nextOpacity) =>
                    dispatch({ type: 'SET_CUSTOMIZATION', payload: { opacity: nextOpacity } })
                  }
                />

                <AnimatedSlider
                  label={t('settings.blurLabel', 'Backdrop Blur Intensity')}
                  description={t('settings.blurDesc', 'Configure background blur radius for the acrylic frosted effect.')}
                  value={customization?.blur ?? 16}
                  min={0}
                  max={40}
                  step={1}
                  unit="px"
                  presets={[
                    { value: 0, label: t('settings.customizationBlurOff', 'Crisp (0px)') },
                    { value: 10, label: t('settings.customizationBlurSoft', 'Soft (10px)') },
                    { value: 16, label: t('settings.customizationBlurAcrylic', 'Acrylic (16px)') },
                    { value: 24, label: '24px' },
                    { value: 36, label: t('settings.customizationBlurDeep', 'Deep (36px)') },
                  ]}
                  onChange={(nextBlur) =>
                    dispatch({ type: 'SET_CUSTOMIZATION', payload: { blur: nextBlur } })
                  }
                />
              </div>
            )}
          </>
        )}

        {/* Telegram-style Application Icon Picker */}
        <div className={styles.field}>
          <label className={styles.label}>{t('settings.sectionIcon', 'Application Icon')}</label>
          <div className={styles.iconGallery}>
            {APP_ICONS.map((icon) => {
              const isSelected = (customization?.appIcon || 'monolith') === icon.id;
              return (
                <button
                  key={icon.id}
                  type="button"
                  className={`${styles.iconCard} ${isSelected ? styles.iconCardActive : ''}`}
                  onClick={() => {
                    dispatch({ type: 'SET_CUSTOMIZATION', payload: { appIcon: icon.id } });
                    setAppIcon(icon.id, state.isActive).catch(() => {});
                  }}
                  title={t(icon.descKey, icon.defaultDesc)}
                >
                  <div className={styles.iconBadgeWrapper}>
                    <img
                      src={icon.preview}
                      alt={t(icon.nameKey, icon.defaultName)}
                      className={styles.iconBadgeImg}
                      draggable={false}
                    />
                    {isSelected && (
                      <span className={styles.iconCheckmark}>
                        <Check size={12} strokeWidth={3} />
                      </span>
                    )}
                  </div>
                  <span className={styles.iconName}>
                    {t(icon.nameKey, icon.defaultName)}
                  </span>
                </button>
              );
            })}
          </div>
          <p className={styles.hint}>
            {t('settings.iconDesc', 'Choose your preferred icon style for the window, taskbar, and system tray.')}
          </p>
        </div>

        <hr className={styles.separator} />

        {/* в”Ђв”Ђ Section 2: Server & Authentication в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ */}
        <div className={styles.sectionHeader}>
          <Radio size={16} />
          <h2 className={styles.sectionTitle}>{t('settings.sectionServer', 'Server & Authentication')}</h2>
        </div>

        {/* API URL */}
        <div className={styles.field}>
          <label className={styles.label} htmlFor="apiUrl">
            {t('settings.apiUrlLabel', 'Whitelist API URL')}
          </label>
          <input
            id="apiUrl"
            type="text"
            className="input"
            placeholder={t('settings.apiUrlPlaceholder', 'http://your-server-ip:1135')}
            value={form.apiUrl}
            onChange={(e) => handleChange('apiUrl', e.target.value)}
          />
          <p className={styles.hint}>
            {t('settings.apiUrlHint', 'Endpoint receiving POST /api/whitelist requests.')}
          </p>
        </div>

        {/* Auth token */}
        <div className={styles.field}>
          <label className={styles.label} htmlFor="authToken">
            {t('settings.tokenLabel', 'Authorization Token (Bearer Key)')}
          </label>
          <div className={styles.tokenRow}>
            <input
              id="authToken"
              type={showToken ? 'text' : 'password'}
              className="input"
              placeholder={t('settings.tokenPlaceholder', 'Bearer authorization key')}
              value={form.authToken}
              onChange={(e) => handleChange('authToken', e.target.value.replace(/^Bearer\s+/i, ''))}
            />
            <button
              type="button"
              className="btn-icon"
              onClick={() => setShowToken((v) => !v)}
              aria-label={showToken ? 'Hide token' : 'Show token'}
              title={showToken ? 'Hide token' : 'Show token'}
            >
              {showToken ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
        </div>

        {/* Upstream Proxy Protocol */}
        <div className={styles.field}>
          <label className={styles.label}>
            {t('settings.proxyProtocolLabel', 'Upstream Proxy Protocol')}
          </label>
          <div className={styles.segmentedControl}>
            <button
              type="button"
              className={`${styles.segmentBtn} ${(form.proxyProtocol || 'http') === 'http' ? styles.segmentBtnActive : ''}`}
              onClick={() => handleProtocolChange('http')}
            >
              HTTP
            </button>
            <button
              type="button"
              className={`${styles.segmentBtn} ${form.proxyProtocol === 'https' ? styles.segmentBtnActive : ''}`}
              onClick={() => handleProtocolChange('https')}
            >
              HTTPS (TLS)
            </button>
            <button
              type="button"
              className={`${styles.segmentBtn} ${form.proxyProtocol === 'socks5' ? styles.segmentBtnActive : ''}`}
              onClick={() => handleProtocolChange('socks5')}
            >
              SOCKS5
            </button>
          </div>
          <p className={styles.hint}>
            {t(
              'settings.proxyProtocolHint',
              'Protocol used to communicate with your remote GOST v3 node (HTTP :3128, HTTPS/TLS :8443, SOCKS5 :1080).'
            )}
          </p>
        </div>

        {/* Upstream Proxy Port */}
        <div className={styles.field}>
          <label className={styles.label} htmlFor="proxyPort">
            {t('settings.proxyPortLabel', 'Upstream Proxy Port')}
          </label>
          <input
            id="proxyPort"
            type="number"
            className="input"
            placeholder={String(getDefaultPortForProtocol(form.proxyProtocol || 'http'))}
            value={form.proxyPort ?? getDefaultPortForProtocol(form.proxyProtocol || 'http')}
            onChange={(e) => handleChange('proxyPort', parseInt(e.target.value, 10) || getDefaultPortForProtocol(form.proxyProtocol || 'http'))}
          />
          <p className={styles.hint}>
            {t(
              'settings.proxyPortHint',
              'Port of the proxy daemon on the remote server (3128 for HTTP, 8443 for HTTPS/TLS, 1080 for SOCKS5).'
            )}
          </p>
        </div>

        {/* Ignore TLS errors toggle (only relevant when HTTPS is selected) */}
        {form.proxyProtocol === 'https' && (
          <div className={styles.toggleRow} style={{ marginTop: 2 }}>
            <div className={styles.toggleText}>
              <span className={styles.toggleTitle}>
                {t('settings.ignoreTlsLabel', 'Allow Self-Signed TLS Certificates')}
              </span>
              <p className={styles.toggleDesc}>
                {t('settings.ignoreTlsDesc', 'Trust self-signed certificates on the remote VPS (recommended for private GOST nodes).')}
              </p>
            </div>
            <label className={styles.switch}>
              <input
                type="checkbox"
                checked={form.ignoreTlsErrors !== false}
                onChange={(e) => handleChange('ignoreTlsErrors', e.target.checked)}
              />
              <span className={styles.slider} />
            </label>
          </div>
        )}

        {/* Save & Test Connection */}
        <div className={styles.actions}>
          <button
            type="button"
            className="btn-secondary"
            onClick={handleTestConnection}
            disabled={testingConnection}
          >
            <RefreshCw size={14} className={testingConnection ? 'animate-spin' : ''} />
            {testingConnection
              ? t('settings.btnTestingConnection', 'Testing...')
              : t('settings.btnTestConnection', 'Test Connection')}
          </button>
          <button type="button" className="btn-primary" onClick={handleSave}>
            <Save size={14} />
            {saved ? t('common.saved', 'Saved') : t('settings.btnSave', 'Save Credentials')}
          </button>
        </div>

        {testResult && (
          <div
            className={`${styles.testNotice} ${
              testResult.type === 'success' ? styles.testSuccess : styles.testError
            }`}
          >
            {testResult.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{testResult.text}</span>
          </div>
        )}

        {/* PAC server & Tunnel Info */}
        <div className={styles.infoCard}>
          <div className={styles.infoRow}>
            <span className={styles.infoLabel}>Active Tunnel Node</span>
            <span className="mono" style={{ color: 'var(--text-primary)', fontSize: 12 }}>
              {(form.proxyProtocol || 'http').toUpperCase()}://{(() => {
                try {
                  const h = new URL(form.apiUrl).hostname;
                  return form.proxyHost || (h && h !== 'localhost' ? h : 'your-server-ip');
                } catch {
                  return form.proxyHost || 'your-server-ip';
                }
              })()}:{form.proxyPort || getDefaultPortForProtocol(form.proxyProtocol || 'http')}
            </span>
          </div>
          <div className={styles.infoRow}>
            <span className={styles.infoLabel}>PAC Auto-Config URL</span>
            <span className="mono" style={{ color: 'var(--text-primary)', fontSize: 12 }}>
              http://127.0.0.1:8182/proxy.pac
            </span>
          </div>
          <div className={styles.infoRow}>
            <span className={styles.infoLabel}>Local Forwarder Port</span>
            <span className="mono" style={{ color: 'var(--text-primary)', fontSize: 12 }}>
              127.0.0.1:8183 (CONNECT Tunnel)
            </span>
          </div>
        </div>

        {/* Live VPS & GOST v3 Server Telemetry */}
        <VpsMetricsCard serverConfig={form} />

        <hr className={styles.separator} />

        {/* в”Ђв”Ђ Section 3: Profile Export & Import Section в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ */}
        <div className={styles.profileSection}>
          <div className={styles.sectionHeader}>
            <Share2 size={16} />
            <h2 className={styles.sectionTitle}>
              {t('settings.sectionTransfer', 'Profile Transfer (Export & Import)')}
            </h2>
          </div>
          <p className={styles.subtitle}>
            {t(
              'settings.transferDesc',
              'Instantly share your proxy credentials and settings with another PC.'
            )}
          </p>

          {/* Export Actions */}
          <div className={styles.exportCard}>
            <div className={styles.exportHeader}>
              <span className={styles.cardHeading}>
                {t('settings.exportTitle', 'Export Current Profile')}
              </span>
              <span className={styles.tag}>{t('common.ready', 'Ready')}</span>
            </div>
            <p className={styles.cardDesc}>
              {t(
                'settings.exportDesc',
                'Copy shareable compact key or download JSON configuration file.'
              )}
            </p>
            <div className={styles.buttonGroup}>
              <button
                type="button"
                className="btn-secondary"
                onClick={handleExportCopy}
                title="Copy shareable pr:// token to clipboard"
              >
                {copiedKey ? <Check size={14} /> : <Copy size={14} />}
                {copiedKey ? t('common.copied', 'Copied') : t('settings.btnCopyKey', 'Copy Share Key')}
              </button>

              <button
                type="button"
                className="btn-secondary"
                onClick={handleExportDownload}
                title="Download JSON configuration"
              >
                <Download size={14} />
                {t('settings.btnDownloadJson', 'Download .json')}
              </button>
            </div>
          </div>

          {/* Import Drag & Drop Zone */}
          <div
            className={`${styles.dropZone} ${isDragOver ? styles.dropZoneActive : ''}`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.txt"
              style={{ display: 'none' }}
              onChange={handleFileInputChange}
            />
            <Upload size={22} className={styles.dropIcon} />
            <div className={styles.dropText}>
              <strong>{t('settings.dropZoneTitle', 'Drag & drop profile file (.json) here')}</strong>
              <span>{t('settings.dropZoneDesc', 'or click to browse from disk')}</span>
            </div>
          </div>

          {/* Paste Key or JSON */}
          <div className={styles.pasteCard}>
            <label className={styles.label} htmlFor="importText">
              {t('settings.pasteLabel', 'Or Paste Share Key / JSON')}
            </label>
            <div className={styles.inputRow}>
              <input
                id="importText"
                type="text"
                className="input"
                placeholder={t('settings.pastePlaceholder', 'pr://eyJhcH... or paste JSON profile')}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') applyProfileData(importText);
                }}
              />
              <button
                type="button"
                className="btn-secondary"
                disabled={!importText.trim()}
                onClick={() => applyProfileData(importText)}
              >
                <FileText size={14} />
                {t('settings.btnLoad', 'Load Profile')}
              </button>
            </div>
          </div>
        </div>

        <hr className={styles.separator} />

        {/* в”Ђв”Ђ Section 4: About & Updates Section в”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђв”Ђ */}
        <div className={styles.aboutSection}>
          <div className={styles.sectionHeader}>
            <Info size={16} />
            <h2 className={styles.sectionTitle}>{t('settings.sectionAbout', 'About & Updates')}</h2>
          </div>
          <p className={styles.subtitle}>
            {t('settings.aboutDesc', 'Client build details, GitHub repository, and update checker.')}
          </p>

          <div className={styles.aboutCard}>
            <div className={styles.aboutGrid}>
              <div className={styles.aboutRow}>
                <span className={styles.aboutLabel}>{t('settings.appLabel', 'Application')}</span>
                <span className={styles.aboutValue}>Proxy Router Desktop</span>
              </div>
              <div className={styles.aboutRow}>
                <span className={styles.aboutLabel}>{t('settings.versionLabel', 'Client Version')}</span>
                <div className={styles.versionBadgeGroup}>
                  <span
                    className="mono"
                    style={{ color: 'var(--text-primary)', fontSize: 13, fontWeight: 600 }}
                  >
                    v{CURRENT_VERSION}
                  </span>
                  <span className={styles.tag}>STABLE</span>
                </div>
              </div>
              <div className={styles.aboutRow}>
                <span className={styles.aboutLabel}>{t('settings.platformLabel', 'Platform')}</span>
                <span className="mono" style={{ color: 'var(--text-sec)', fontSize: 12 }}>
                  Windows x64 • Tauri 2 + Rust
                </span>
              </div>
              <div className={styles.aboutRow}>
                <span className={styles.aboutLabel}>{t('settings.repoLabel', 'Repository')}</span>
                <button
                  type="button"
                  className={styles.linkButton}
                  onClick={() => openExternalLink(GITHUB_REPO_URL)}
                  title="Open GitHub repository"
                >
                  <span className="mono" style={{ fontSize: 12 }}>
                    github.com/{GITHUB_REPO}
                  </span>
                  <ExternalLink size={12} />
                </button>
              </div>
            </div>

            {/* Update Checker Block */}
            <div className={styles.updateBlock}>
              <div className={styles.updateHeader}>
                <div className={styles.updateTitleGroup}>
                  <span className={styles.cardHeading}>
                    {t('settings.updatesTitle', 'Software Updates')}
                  </span>
                  {updateState.checkedAt && (
                    <span className={styles.checkedTime}>
                      {t('settings.lastChecked', 'Checked:')} {updateState.checkedAt}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  className="btn-secondary"
                  onClick={handleCheckUpdate}
                  disabled={updateState.status === 'checking'}
                >
                  <RefreshCw
                    size={13}
                    className={updateState.status === 'checking' ? styles.spin : ''}
                  />
                  {updateState.status === 'checking'
                    ? t('settings.btnChecking', 'Checking...')
                    : t('settings.btnCheckUpdates', 'Check for Updates')}
                </button>
              </div>

              {/* Status Messages */}
              {updateState.status === 'latest' && (
                <div className={styles.updateStatusLatest}>
                  <CheckCircle2 size={15} className={styles.statusSuccessIcon} />
                  <span>{updateState.message}</span>
                </div>
              )}

              {updateState.status === 'available' && (
                <div className={styles.updateStatusAvailable}>
                  <div className={styles.availableInfo}>
                    <span className={styles.availableTag}>NEW RELEASE</span>
                    <span className={styles.availableText}>{updateState.message}</span>
                  </div>
                  <button
                    type="button"
                    className="btn-primary"
                    style={{ padding: '6px 12px', fontSize: 12 }}
                    onClick={() => openExternalLink(updateState.releaseUrl)}
                  >
                    <Download size={13} />
                    {t('settings.btnDownloadUpdate', 'Download Update')}
                  </button>
                </div>
              )}

              {updateState.status === 'error' && (
                <div className={styles.updateStatusError}>
                  <AlertCircle size={15} />
                  <span>{updateState.message}</span>
                  <button
                    type="button"
                    className={styles.errorLink}
                    onClick={() => openExternalLink(GITHUB_RELEASES_URL)}
                  >
                    {t('settings.manualReleases', 'Open GitHub Releases')}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
