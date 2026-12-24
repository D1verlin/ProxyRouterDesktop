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

  const handleImport = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        dispatch({ type: 'IMPORT_SETTINGS', payload: parsed });
        const sc = parsed.serverConfig || parsed.server || {};
        if (sc.apiUrl !== undefined) setApiUrl(sc.apiUrl);
        if (sc.authToken !== undefined) setAuthToken(sc.authToken);
        if (sc.proxyHost !== undefined) setProxyHost(sc.proxyHost);
        if (sc.proxyProtocol || sc.protocol) setProtocol(sc.proxyProtocol || sc.protocol);
        setStatus({ ok: true, msg: 'JSON imported' });
      } catch (err) {
        setStatus({ ok: false, msg: `Import error: ${err.message}` });
      }
    };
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

        <div className={styles.ioRow}>
          <button className="btn-secondary" style={{ flex: 1 }} onClick={handleExport}>
            <Download size={15} /> {t('settings.exportConfig')}
          </button>
          <button className="btn-secondary" style={{ flex: 1 }} onClick={() => fileInputRef.current?.click()}>
            <Upload size={15} /> {t('settings.importConfig')}
          </button>
          <input ref={fileInputRef} type="file" accept="application/json" style={{ display: 'none' }} onChange={handleImport} />
        </div>
      </section>
    </div>
  );
}
