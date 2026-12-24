import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  RefreshCw,
  Copy,
  Check,
  Wifi,
  Activity,
  Layers,
  Share,
  X,
  AlertCircle,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { fetchHealth, fetchMyIp, addWhitelistIp } from '../services/api';
import MobileGlobe from '../components/MobileGlobe';
import VelaHeroMobile from '../components/VelaHeroMobile';
import styles from './Dashboard.module.css';

export default function Dashboard({ onVelaTintChange }) {
  const navigate = useNavigate();
  const { state, dispatch, t } = useAppStore();
  const {
    isAuthorized,
    publicIp,
    vpsLatency,
    vpsOnline,
    proxyMode,
    presetSites,
    customDomains,
    serverConfig,
    theme,
  } = state;

  const isVela = theme === 'vela';
  const isConfigured = Boolean(serverConfig.authToken?.trim());
  const [isAuthorizing, setIsAuthorizing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedIp, setCopiedIp] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showInstallTip, setShowInstallTip] = useState(false);

  const activeCount = presetSites.filter(s => s.enabled).length + customDomains.length;

  useEffect(() => {
    const isStandalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;
    const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const dismissed = localStorage.getItem('pr_install_tip_dismissed') === '1';
    if (!isStandalone && isIos && !dismissed) {
      setShowInstallTip(true);
    }
  }, []);

  const refreshTelemetry = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const [healthRes, ipRes] = await Promise.allSettled([
        fetchHealth(serverConfig.apiUrl),
        fetchMyIp(serverConfig.apiUrl),
      ]);
      if (healthRes.status === 'fulfilled') {
        dispatch({
          type: 'SET_VPS_HEALTH',
          payload: { online: true, latencyMs: healthRes.value.latencyMs },
        });
      } else {
        dispatch({ type: 'SET_VPS_HEALTH', payload: { online: false } });
      }
      if (ipRes.status === 'fulfilled' && ipRes.value) {
        dispatch({ type: 'SET_PUBLIC_IP', payload: ipRes.value });
      }
    } finally {
      setIsRefreshing(false);
    }
  }, [serverConfig.apiUrl, dispatch]);

  useEffect(() => {
    refreshTelemetry();
  }, [refreshTelemetry]);

  const handleAuthorize = async () => {
    if (isAuthorizing) return;
    setErrorMsg('');

    if (!isConfigured) {
      navigate('/settings');
      return;
    }

    setIsAuthorizing(true);
    try {
      const ip = publicIp || (await fetchMyIp(serverConfig.apiUrl));
      if (ip) dispatch({ type: 'SET_PUBLIC_IP', payload: ip });

      const res = await addWhitelistIp(serverConfig.apiUrl, serverConfig.authToken.trim(), ip);
      dispatch({ type: 'SET_AUTHORIZED', payload: true });
      dispatch({
        type: 'ADD_LOG',
        payload: {
          category: 'AUTH',
          level: 'info',
          msg: `iPhone IP ${res.ip || ip} whitelisted (${res.user || 'ok'})`,
        },
      });
      await refreshTelemetry();
    } catch (err) {
      setErrorMsg(err.message || 'Authorization failed');
      dispatch({ type: 'SET_AUTHORIZED', payload: false });
      dispatch({
        type: 'ADD_LOG',
        payload: { category: 'AUTH', level: 'error', msg: `Whitelist failed: ${err.message}` },
      });
    } finally {
      setIsAuthorizing(false);
    }
  };

  const handleToggleMode = () => {
    const next = proxyMode === 'global' ? 'split' : 'global';
    dispatch({ type: 'SET_PROXY_MODE', payload: next });
    dispatch({
      type: 'ADD_LOG',
      payload: { category: 'ROUTE', level: 'info', msg: `Routing mode switched to ${next.toUpperCase()}` },
    });
  };

  const handleCopyIp = () => {
    if (!publicIp) return;
    navigator.clipboard?.writeText(publicIp);
    setCopiedIp(true);
    setTimeout(() => setCopiedIp(false), 1600);
  };

  const dismissInstallTip = () => {
    setShowInstallTip(false);
    localStorage.setItem('pr_install_tip_dismissed', '1');
  };

  return (
    <div className={styles.page}>
      {/* Top Status Bar */}
      <div className={styles.topRow}>
        <div className={styles.brand}>
          <span className={styles.brandDot} data-online={vpsOnline === true} />
          <span className={styles.brandName}>Proxy Router</span>
        </div>
        <span className={`badge ${vpsOnline === true ? 'success' : vpsOnline === false ? 'danger' : ''}`}>
          <Wifi size={12} />
          {vpsOnline === true
            ? `${t('dashboard.statusOnline')}${vpsLatency != null ? ` · ${vpsLatency}ms` : ''}`
            : vpsOnline === false
              ? t('dashboard.offlineServer')
              : '...'}
        </span>
      </div>

      {/* Hero Visualizer: Vela Clay Ticker OR Dark Monolith 3D Globe */}
      {isVela ? (
        <VelaHeroMobile
          isAuthorized={isAuthorized}
          isAuthorizing={isAuthorizing}
          onTintChange={onVelaTintChange}
        />
      ) : (
        <MobileGlobe
          isAuthorized={isAuthorized}
          isAuthorizing={isAuthorizing}
          isUnconfigured={!isConfigured}
        />
      )}

      {/* Primary Action Button */}
      <div className={styles.ctaWrap}>
        {!isConfigured ? (
          <button className="btn-primary" style={{ width: '100%' }} onClick={() => navigate('/settings')}>
            {t('dashboard.notConfigured')}
          </button>
        ) : (
          <>
            <button
              className={`btn-primary ${styles.authBtn} ${isAuthorized ? styles.authBtnOk : ''}`}
              onClick={handleAuthorize}
              disabled={isAuthorizing}
            >
              <ShieldCheck size={20} />
              {isAuthorizing
                ? t('dashboard.authorizing')
                : isAuthorized
                  ? t('dashboard.authorizedBtn')
                  : t('dashboard.authorizeBtn')}
            </button>
            <p className={styles.hint}>{t('dashboard.reauthorizeHint')}</p>
          </>
        )}

        {errorMsg && (
          <div className={styles.errorBanner}>
            <AlertCircle size={15} />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Telemetry Grid */}
      <div className={styles.statsGrid}>
        <div className={`card ${styles.statCard}`}>
          <div className={styles.statLabel}>
            <span>{t('dashboard.publicIp')}</span>
            <div className={styles.statActions}>
              {publicIp && (
                <button className={styles.miniBtn} onClick={handleCopyIp} aria-label="Copy IP">
                  {copiedIp ? <Check size={13} /> : <Copy size={13} />}
                </button>
              )}
              <button
                className={`${styles.miniBtn} ${isRefreshing ? styles.spin : ''}`}
                onClick={refreshTelemetry}
                aria-label={t('dashboard.refreshIp')}
              >
                <RefreshCw size={13} />
              </button>
            </div>
          </div>
          <div className={`${styles.statValue} mono`}>{publicIp || '—'}</div>
        </div>

        <button className={`card ${styles.statCard} ${styles.clickableCard}`} onClick={handleToggleMode}>
          <div className={styles.statLabel}>
            <span>{t('dashboard.mode')}</span>
            <Activity size={13} />
          </div>
          <div className={styles.statValue}>
            {proxyMode === 'global' ? 'Global' : 'Split'}
          </div>
          <div className={styles.statSub}>
            {proxyMode === 'global' ? t('dashboard.globalMode') : t('dashboard.splitMode')}
          </div>
        </button>

        <button className={`card ${styles.statCard} ${styles.clickableCard}`} onClick={() => navigate('/sites')}>
          <div className={styles.statLabel}>
            <span>{t('dashboard.services')}</span>
            <Layers size={13} />
          </div>
          <div className={styles.statValue}>{activeCount}</div>
          <div className={styles.statSub}>{serverConfig.proxyProtocol.toUpperCase()} :{serverConfig.proxyPort}</div>
        </button>

        <button className={`card ${styles.statCard} ${styles.clickableCard}`} onClick={() => navigate('/ios')}>
          <div className={styles.statLabel}>
            <span>iOS PAC & Apps</span>
            <Share size={13} />
          </div>
          <div className={styles.statValue}>Setup →</div>
          <div className={styles.statSub}>Wi-Fi · LTE · DoH</div>
        </button>
      </div>

      {/* Safari Add to Home Screen Tip */}
      {showInstallTip && (
        <div className={`card ${styles.installCard}`}>
          <div className={styles.installHead}>
            <span className={styles.installTitle}>{t('dashboard.installTitle')}</span>
            <button className={styles.miniBtn} onClick={dismissInstallTip} aria-label="Dismiss">
              <X size={15} />
            </button>
          </div>
          <p className={styles.installDesc}>{t('dashboard.installDesc')}</p>
        </div>
      )}
    </div>
  );
}
