import { useState, useEffect, useCallback, useRef } from 'react';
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
  ArrowDown,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { fetchHealth, fetchMyIp, addWhitelistIp, fetchDiagnostics } from '../services/api';
import MobileGlobe from '../components/MobileGlobe';
import VelaHeroMobile from '../components/VelaHeroMobile';
import styles from './Dashboard.module.css';

export default function Dashboard({ onVelaTintChange }) {
  const navigate = useNavigate();
  const { state, dispatch, t, showToast } = useAppStore();
  const {
    isAuthorized,
    publicIp,
    vpsLatency,
    vpsOnline,
    diagnostics,
    autoWhitelistOnOpen,
    proxyMode,
    presetSites,
    customDomains,
    serverConfig,
    theme,
    language,
  } = state;

  const isVela = theme === 'vela';
  const token = serverConfig.authToken?.trim();
  const isConfigured = Boolean(token);

  const [isAuthorizing, setIsAuthorizing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedIp, setCopiedIp] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showInstallTip, setShowInstallTip] = useState(false);
  const [pullDist, setPullDist] = useState(0);

  const touchStartYRef = useRef(0);
  const autoAuthBusyRef = useRef(false);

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

  const refreshTelemetry = useCallback(
    async ({ allowAutoWhitelist = false, silent = false } = {}) => {
      if (!silent) setIsRefreshing(true);
      try {
        const [healthRes, diagRes, ipRes] = await Promise.allSettled([
          fetchHealth(serverConfig.apiUrl),
          token ? fetchDiagnostics(serverConfig.apiUrl, token) : Promise.resolve(null),
          !token ? fetchMyIp(serverConfig.apiUrl) : Promise.resolve(null),
        ]);

        if (healthRes.status === 'fulfilled') {
          dispatch({
            type: 'SET_VPS_HEALTH',
            payload: { online: true, latencyMs: healthRes.value.latencyMs },
          });
        } else {
          dispatch({ type: 'SET_VPS_HEALTH', payload: { online: false } });
        }

        if (diagRes.status === 'fulfilled' && diagRes.value) {
          const diag = diagRes.value;
          dispatch({ type: 'SET_DIAGNOSTICS', payload: diag });

          // Auto-whitelist if enabled and current iPhone IP is NOT yet in nftables
          if (
            allowAutoWhitelist &&
            autoWhitelistOnOpen &&
            token &&
            diag.ip &&
            !diag.isWhitelisted &&
            !autoAuthBusyRef.current
          ) {
            autoAuthBusyRef.current = true;
            try {
              await addWhitelistIp(serverConfig.apiUrl, token, diag.ip);
              dispatch({
                type: 'SET_DIAGNOSTICS',
                payload: { ...diag, isWhitelisted: true },
              });
              dispatch({
                type: 'ADD_LOG',
                payload: {
                  category: 'AUTO',
                  level: 'info',
                  msg: `Auto-whitelisted IP ${diag.ip} on app open`,
                },
              });
              showToast(
                language === 'ru'
                  ? `IP ${diag.ip} автоматически авторизован`
                  : `IP ${diag.ip} auto-authorized`,
                'success'
              );
            } catch {
              // ignore silent auto-whitelist error
            } finally {
              autoAuthBusyRef.current = false;
            }
          }
        } else if (ipRes.status === 'fulfilled' && ipRes.value) {
          dispatch({ type: 'SET_PUBLIC_IP', payload: ipRes.value });
        }
      } finally {
        if (!silent) setIsRefreshing(false);
      }
    },
    [serverConfig.apiUrl, token, autoWhitelistOnOpen, dispatch, showToast, language]
  );

  // Initial check + auto-check on visibilitychange (returning to PWA) & online reconnect
  useEffect(() => {
    refreshTelemetry({ allowAutoWhitelist: true });

    const handleResume = () => {
      if (document.visibilityState === 'visible') {
        refreshTelemetry({ allowAutoWhitelist: true, silent: true });
      }
    };
    const handleOnline = () => {
      refreshTelemetry({ allowAutoWhitelist: true, silent: true });
    };

    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('online', handleOnline);
    return () => {
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('online', handleOnline);
    };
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

      const res = await addWhitelistIp(serverConfig.apiUrl, token, ip);
      dispatch({ type: 'SET_AUTHORIZED', payload: true });
      dispatch({
        type: 'ADD_LOG',
        payload: {
          category: 'AUTH',
          level: 'info',
          msg: `iPhone IP ${res.ip || ip} whitelisted (${res.user || 'ok'})`,
        },
      });
      showToast(
        language === 'ru' ? `IP ${res.ip || ip} авторизован` : `IP ${res.ip || ip} authorized`,
        'success'
      );
      await refreshTelemetry({ silent: true });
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
    showToast(
      language === 'ru'
        ? `Режим: ${next === 'global' ? 'Global (весь трафик)' : 'Split (выборочно)'}`
        : `Mode: ${next.toUpperCase()}`,
      'info'
    );
    dispatch({
      type: 'ADD_LOG',
      payload: { category: 'ROUTE', level: 'info', msg: `Routing mode switched to ${next.toUpperCase()}` },
    });
  };

  const handleCopyIp = () => {
    if (!publicIp) return;
    navigator.clipboard?.writeText(publicIp);
    setCopiedIp(true);
    showToast(`${t('dashboard.copied')}: ${publicIp}`, 'success');
    setTimeout(() => setCopiedIp(false), 1600);
  };

  const dismissInstallTip = () => {
    setShowInstallTip(false);
    localStorage.setItem('pr_install_tip_dismissed', '1');
  };

  // Pull-to-refresh touch handlers
  const handleTouchStart = (e) => {
    const scroller = e.currentTarget.closest('main');
    if (scroller && scroller.scrollTop <= 0) {
      touchStartYRef.current = e.touches[0].clientY;
    } else {
      touchStartYRef.current = 0;
    }
  };

  const handleTouchMove = (e) => {
    if (!touchStartYRef.current) return;
    const dy = e.touches[0].clientY - touchStartYRef.current;
    if (dy > 0 && dy < 110) {
      setPullDist(dy);
    }
  };

  const handleTouchEnd = () => {
    if (pullDist > 58) {
      refreshTelemetry({ allowAutoWhitelist: true });
      showToast(language === 'ru' ? 'Обновление статуса...' : 'Refreshing...', 'info');
    }
    setPullDist(0);
    touchStartYRef.current = 0;
  };

  return (
    <div
      className={styles.page}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {/* Pull-to-Refresh indicator */}
      {pullDist > 16 && (
        <div className={styles.pullBar} style={{ opacity: Math.min(1, pullDist / 60) }}>
          <ArrowDown size={14} style={{ transform: pullDist > 58 ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />
          <span>{pullDist > 58 ? (language === 'ru' ? 'Отпустите для обновления' : 'Release to refresh') : (language === 'ru' ? 'Потяните для обновления' : 'Pull to refresh')}</span>
        </div>
      )}

      {/* Top Status Bar (no green dot next to Proxy Router) */}
      <div className={styles.topRow}>
        <div className={styles.brand}>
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
              <ShieldCheck size={19} />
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
                onClick={() => refreshTelemetry({ allowAutoWhitelist: false })}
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

      {/* Live GOST Ports Health Strip */}
      {diagnostics?.gost && (
        <div className={`card ${styles.healthStrip}`}>
          <span className={styles.healthLabel}>GOST v3</span>
          <div className={styles.portPills}>
            <span className={`badge ${diagnostics.gost.http ? 'success' : 'danger'}`}>HTTP :3128</span>
            <span className={`badge ${diagnostics.gost.https ? 'success' : 'danger'}`}>TLS :8443</span>
            <span className={`badge ${diagnostics.gost.socks5 ? 'success' : 'danger'}`}>SOCKS5 :1080</span>
          </div>
        </div>
      )}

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
