import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Check,
  AlertCircle,
  Terminal,
  Download,
  Upload,
  Moon,
  Sun,
  ChevronRight,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { fetchHealth, PROTOCOL_PORTS } from '../services/api';
import VpsMetricsCard from '../components/VpsMetricsCard';
import appStyles from '../App.module.css';
import styles from './Settings.module.css';

const PROTOCOLS = [
  { id: 'http',   label: 'HTTP',   port: 3128 },
  { id: 'https',  label: 'HTTPS',  port: 8443 },
  { id: 'socks5', label: 'SOCKS5', port: 1080 },
];

export default function Settings() {
  const navigate = useNavigate();
  const { state, dispatch, t } = useAppStore();
  const { serverConfig, theme, language } = state;

  const [apiUrl, setApiUrl] = useState(serverConfig.apiUrl || '');
  const [authToken, setAuthToken] = useState(serverConfig.authToken || '');
  const [proxyHost, setProxyHost] = useState(serverConfig.proxyHost || '');
  const [protocol, setProtocol] = useState(serverConfig.proxyProtocol || 'http');
  const [importKeyText, setImportKeyText] = useState('');
  const [status, setStatus] = useState(null); // { ok, msg }
  const [testing, setTesting] = useState(false);
  const fileInputRef = useRef(null);

  const handleSaveAndTest = async () => {
    setTesting(true);
    setStatus(null);
    const nextCfg = {
      apiUrl: apiUrl.trim(),
      authToken: authToken.trim(),
      proxyHost: proxyHost.trim(),
      proxyProtocol: protocol,
      proxyPort: PROTOCOL_PORTS[protocol] || 3128,
    };
    dispatch({ type: 'UPDATE_SERVER_CONFIG', payload: nextCfg });

    try {
      const health = await fetchHealth(nextCfg.apiUrl);
      dispatch({
        type: 'SET_VPS_HEALTH',
        payload: { online: true, latencyMs: health.latencyMs },
      });
      setStatus({ ok: true, msg: `${t('settings.savedOk')} (${health.latencyMs}ms)` });
      dispatch({
        type: 'ADD_LOG',
        payload: { category: 'CFG', level: 'info', msg: `Server config saved (VPS latency ${health.latencyMs}ms)` },
      });
    } catch (err) {
      dispatch({ type: 'SET_VPS_HEALTH', payload: { online: false } });
      setStatus({ ok: false, msg: `${t('settings.savedErr')}: ${err.message}` });
    } finally {
      setTesting(false);
    }
  };

  const handleExport = () => {
    const payload = {
      serverConfig: state.serverConfig,
      proxyMode: state.proxyMode,
      customDomains: state.customDomains,
      theme: state.theme,
      language: state.language,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'proxy-router-ios-settings.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const applyImportedRaw = (rawText) => {
    try {
      let jsonStr = String(rawText || '').trim();
      if (jsonStr.startsWith('pr://')) {
        jsonStr = decodeURIComponent(escape(atob(jsonStr.slice(5))));
      }
      const parsed = JSON.parse(jsonStr);
      const src = parsed.serverConfig || parsed.server || parsed;

      const rawToken = (src.authToken || src.token || '').trim();
      const rawApi = (src.apiUrl || '').trim();
      let rawHost = (src.proxyHost || src.host || '').trim();
      if (!rawHost && rawApi) {
        try { rawHost = new URL(rawApi).hostname; } catch { /* ignore */ }
      }
      if (rawHost && rawHost.includes('your-server')) rawHost = '';

      if (!rawToken && !rawApi && !rawHost) {
        throw new Error('No authToken or server settings found in profile');
      }

      dispatch({ type: 'IMPORT_SETTINGS', payload: parsed });

      const isHttpsPage = typeof window !== 'undefined' && window.location.protocol === 'https:';
      if (rawApi && !rawApi.includes('your-server')) {
        setApiUrl(isHttpsPage && rawApi.startsWith('http://') ? '' : rawApi);
      }
      if (rawToken) setAuthToken(rawToken);
      if (rawHost) setProxyHost(rawHost);
      const nextProto = src.proxyProtocol || src.protocol;
      if (nextProto && ['http', 'https', 'socks5'].includes(nextProto)) {
        setProtocol(nextProto);
      }

      setImportKeyText('');
      setStatus({
        ok: true,
        msg: rawToken
          ? `Профиль загружен (${rawHost || 'VPS'})`
          : 'Профиль загружен',
      });
      dispatch({
        type: 'ADD_LOG',
        payload: { category: 'CFG', level: 'info', msg: `Imported profile (${rawHost || 'same-origin'})` },
      });
    } catch (err) {
      setStatus({ ok: false, msg: `Ошибка импорта: ${err.message}` });
    }
  };

  const handleImport = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => applyImportedRaw(reader.result);
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className={styles.page}>
      <div className={appStyles.pageHeader}>
        <div>
          <h1 className={appStyles.pageTitle}>{t('settings.title')}</h1>
          <p className={appStyles.pageSubtitle}>{t('settings.subtitle')}</p>
        </div>
      </div>

      {/* VPS Server Settings */}
      <section className={`card ${styles.section}`}>
        <h2 className={styles.secTitle}>{t('settings.serverSection')}</h2>

        <label className={styles.field}>
          <span>{t('settings.apiUrl')}</span>
          <input
            type="url"
            className="input mono"
            placeholder={typeof window !== 'undefined' ? window.location.origin : 'https://ppios.diverlin.ru'}
            value={apiUrl}
            onChange={e => setApiUrl(e.target.value)}
          />
          <small>{t('settings.apiUrlHint')}</small>
        </label>

        <label className={styles.field}>
          <span>{t('settings.authToken')}</span>
          <input
            type="password"
            className="input mono"
            placeholder="Bearer token..."
            value={authToken}
            onChange={e => setAuthToken(e.target.value)}
          />
        </label>

        <label className={styles.field}>
          <span>{t('settings.proxyHost')}</span>
          <input
            type="text"
            className="input mono"
            placeholder="2.27.25.190"
            value={proxyHost}
            onChange={e => setProxyHost(e.target.value)}
          />
        </label>

        <div className={styles.field}>
          <span>{t('settings.protocol')}</span>
          <div className={styles.protoRow}>
            {PROTOCOLS.map(p => (
              <button
                key={p.id}
                type="button"
                className={`${styles.protoBtn} ${protocol === p.id ? styles.protoActive : ''}`}
                onClick={() => setProtocol(p.id)}
              >
                <strong>{p.label}</strong>
                <span className="mono">:{p.port}</span>
              </button>
            ))}
          </div>
        </div>

        <button className="btn-primary" style={{ width: '100%' }} onClick={handleSaveAndTest} disabled={testing}>
          {t('settings.saveTest')}
        </button>

        {status && (
          <div className={`badge ${status.ok ? 'success' : 'danger'}`} style={{ justifyContent: 'center', padding: '8px 12px' }}>
            {status.ok ? <Check size={14} /> : <AlertCircle size={14} />}
            <span>{status.msg}</span>
          </div>
        )}
      </section>

      {/* Live VPS & GOST Telemetry */}
      <VpsMetricsCard />

      {/* Appearance */}
      <section className={`card ${styles.section}`}>
        <h2 className={styles.secTitle}>{t('settings.appearanceSection')}</h2>

        <div className={styles.rowBetween}>
          <span>{t('settings.theme')}</span>
          <div className={styles.toggleGroup}>
            <button
              className={`${styles.pillBtn} ${theme === 'dark-monolith' ? styles.pillActive : ''}`}
              onClick={() => dispatch({ type: 'SET_THEME', payload: 'dark-monolith' })}
            >
              <Moon size={14} /> {t('settings.themeDark')}
            </button>
            <button
              className={`${styles.pillBtn} ${theme === 'vela' ? styles.pillActive : ''}`}
              onClick={() => dispatch({ type: 'SET_THEME', payload: 'vela' })}
            >
              <Sun size={14} /> {t('settings.themeVela')}
            </button>
          </div>
        </div>

        <div className={styles.rowBetween}>
          <span>{t('settings.language')}</span>
          <div className={styles.toggleGroup}>
            <button
              className={`${styles.pillBtn} ${language === 'ru' ? styles.pillActive : ''}`}
              onClick={() => dispatch({ type: 'SET_LANGUAGE', payload: 'ru' })}
            >
              RU
            </button>
            <button
              className={`${styles.pillBtn} ${language === 'en' ? styles.pillActive : ''}`}
              onClick={() => dispatch({ type: 'SET_LANGUAGE', payload: 'en' })}
            >
              EN
            </button>
          </div>
        </div>

        <div className={styles.rowBetween}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span>{language === 'ru' ? 'Авто-вайтлист при открытии' : 'Auto-whitelist on open'}</span>
            <small style={{ fontSize: 11, color: 'var(--text-hint)', fontWeight: 400 }}>
              {language === 'ru' ? 'Автоматически обновлять IP при смене Wi-Fi ↔ LTE' : 'Auto-authorize IP when switching networks'}
            </small>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={state.autoWhitelistOnOpen}
            className={`ios-switch ${state.autoWhitelistOnOpen ? 'on' : ''}`}
            onClick={() => dispatch({ type: 'SET_AUTO_WHITELIST', payload: !state.autoWhitelistOnOpen })}
          />
        </div>
      </section>

      {/* Tools & Activity Log */}
      <section className={`card ${styles.section}`}>
        <h2 className={styles.secTitle}>{t('settings.toolsSection')}</h2>

        <button className={styles.actionRow} onClick={() => navigate('/logs')}>
          <div className={styles.actionLeft}>
            <Terminal size={17} />
            <span>{t('settings.activityLog')}</span>
          </div>
          <ChevronRight size={17} />
        </button>

        <div className={styles.keyImportRow}>
          <input
            type="text"
            className="input mono"
            placeholder="pr://... или JSON профиля"
            value={importKeyText}
            onChange={e => setImportKeyText(e.target.value)}
          />
          <button
            className="btn-primary"
            style={{ minWidth: 56, padding: '0 14px' }}
            disabled={!importKeyText.trim()}
            onClick={() => applyImportedRaw(importKeyText)}
          >
            OK
          </button>
        </div>

        <div className={styles.ioRow}>
          <button className={`btn-secondary ${styles.ioBtn}`} onClick={handleExport}>
            <Download size={15} />
            <span>{language === 'ru' ? 'Экспорт JSON' : 'Export JSON'}</span>
          </button>
          <button className={`btn-secondary ${styles.ioBtn}`} onClick={() => fileInputRef.current?.click()}>
            <Upload size={15} />
            <span>{language === 'ru' ? 'Импорт JSON' : 'Import JSON'}</span>
          </button>
          <input ref={fileInputRef} type="file" accept=".json,application/json,text/plain" style={{ display: 'none' }} onChange={handleImport} />
        </div>
      </section>
    </div>
  );
}
