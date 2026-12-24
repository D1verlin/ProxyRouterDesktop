import { useState, useEffect, useCallback } from 'react';
import { Cpu, HardDrive, Activity, Shield, RefreshCw } from 'lucide-react';
import {
  useAppStore,
  getEffectiveApiUrl,
  getEffectiveAuthToken,
} from '../store/useAppStore';
import { useTauri } from '../hooks/useTauri';
import styles from './VpsMetricsCard.module.css';

function formatUptime(sec, lang) {
  if (sec == null || !Number.isFinite(sec)) return '—';
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (lang === 'ru') {
    if (d > 0) return `${d}д ${h}ч`;
    if (h > 0) return `${h}ч ${m}м`;
    return `${m}м`;
  }
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export default function VpsMetricsCard({ serverConfig }) {
  const { state } = useAppStore();
  const { apiWhitelistRequest } = useTauri();
  const language = state.language || 'en';

  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const apiUrl = getEffectiveApiUrl(serverConfig || state.serverConfig);
  const token = getEffectiveAuthToken(serverConfig || state.serverConfig);

  const loadMetrics = useCallback(async () => {
    if (!apiUrl || !token || apiUrl.includes('your-server-ip')) return;
    setLoading(true);
    setError('');
    try {
      const data = await apiWhitelistRequest(`${apiUrl}/api/metrics`, 'GET', token);
      if (data && data.ok) {
        setMetrics(data);
      } else {
        setError(language === 'ru' ? 'Обновите API на сервере' : 'Update VPS API');
      }
    } catch (err) {
      setError(err?.message || (language === 'ru' ? 'Недоступно' : 'Unavailable'));
    } finally {
      setLoading(false);
    }
  }, [apiUrl, token, apiWhitelistRequest, language]);

  useEffect(() => {
    loadMetrics();
  }, [loadMetrics]);

  if (!apiUrl || !token || apiUrl.includes('your-server-ip')) return null;

  return (
    <div className={styles.card}>
      <div className={styles.header}>
        <div className={styles.titleRow}>
          <Activity size={14} />
          <span>{language === 'ru' ? 'Состояние VPS и GOST v3' : 'VPS & GOST v3 Telemetry'}</span>
        </div>
        <button
          type="button"
          className="btn-icon"
          onClick={loadMetrics}
          disabled={loading}
          title={language === 'ru' ? 'Обновить метрики' : 'Refresh metrics'}
        >
          <RefreshCw size={13} className={loading ? styles.spin : ''} />
        </button>
      </div>

      {error && !metrics ? (
        <div className={styles.empty}>{error}</div>
      ) : !metrics ? (
        <div className={styles.empty}>
          {loading ? (language === 'ru' ? 'Загрузка метрик...' : 'Loading metrics...') : '—'}
        </div>
      ) : (
        <div className={styles.grid}>
          <div className={styles.cell}>
            <div className={styles.cellHead}>
              <Cpu size={13} />
              <span>CPU</span>
              <strong className="mono">{metrics.cpuPercent}%</strong>
            </div>
            <div className={styles.bar}>
              <div className={styles.fill} style={{ width: `${Math.min(100, metrics.cpuPercent)}%` }} />
            </div>
            <span className={`${styles.sub} mono`}>
              load {metrics.load1 ?? 0} · {metrics.cpuCores || 1}c
            </span>
          </div>

          <div className={styles.cell}>
            <div className={styles.cellHead}>
              <HardDrive size={13} />
              <span>RAM</span>
              <strong className="mono">{metrics.memPercent}%</strong>
            </div>
            <div className={styles.bar}>
              <div className={styles.fill} style={{ width: `${Math.min(100, metrics.memPercent)}%` }} />
            </div>
            <span className={`${styles.sub} mono`}>
              {metrics.memUsedMb} / {metrics.memTotalMb} MB
            </span>
          </div>

          <div className={styles.cellRow}>
            <Activity size={13} />
            <span>GOST v3</span>
            <span className={`${styles.pill} ${metrics.gost?.active ? styles.pillOk : styles.pillErr} mono`}>
              {metrics.gost?.active
                ? `UP ${formatUptime(metrics.gost.uptimeSec ?? metrics.serverUptimeSec, language)}`
                : 'OFFLINE'}
            </span>
          </div>

          <div className={styles.cellRow}>
            <Shield size={13} />
            <span>nftables</span>
            <span className={`${styles.pill} mono`}>{metrics.whitelistCount} IP</span>
          </div>
        </div>
      )}
    </div>
  );
}
