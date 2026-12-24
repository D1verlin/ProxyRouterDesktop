import { useState, useEffect, useCallback } from 'react';
import { Cpu, HardDrive, Activity, Shield, RefreshCw } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { fetchServerMetrics } from '../services/api';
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

export default function VpsMetricsCard() {
  const { state } = useAppStore();
  const { serverConfig, language } = state;
  const token = serverConfig.authToken?.trim();

  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const data = await fetchServerMetrics(serverConfig.apiUrl, token);
      if (data?.ok) setMetrics(data);
    } catch {
      // ignore if older server
    } finally {
      setLoading(false);
    }
  }, [serverConfig.apiUrl, token]);

  useEffect(() => {
    load();
  }, [load]);

  if (!token) return null;

  return (
    <section className={`card ${styles.card}`}>
      <div className={styles.head}>
        <span className={styles.title}>
          {language === 'ru' ? 'Мониторинг VPS & GOST' : 'VPS & GOST Telemetry'}
        </span>
        <button className="btn-icon" style={{ width: 30, height: 30 }} onClick={load} disabled={loading} aria-label="Refresh metrics">
          <RefreshCw size={13} className={loading ? styles.spin : ''} />
        </button>
      </div>

      {!metrics ? (
        <div className={styles.loading}>
          {loading ? (language === 'ru' ? 'Загрузка метрик...' : 'Loading metrics...') : '—'}
        </div>
      ) : (
        <div className={styles.grid}>
          <div className={styles.metric}>
            <div className={styles.metricHead}>
              <Cpu size={13} />
              <span>CPU</span>
              <strong className="mono">{metrics.cpuPercent}%</strong>
            </div>
            <div className={styles.bar}>
              <div className={styles.fill} style={{ width: `${Math.min(100, metrics.cpuPercent)}%` }} />
            </div>
          </div>

          <div className={styles.metric}>
            <div className={styles.metricHead}>
              <HardDrive size={13} />
              <span>RAM</span>
              <strong className="mono">{metrics.memPercent}%</strong>
            </div>
            <div className={styles.bar}>
              <div className={styles.fill} style={{ width: `${Math.min(100, metrics.memPercent)}%` }} />
            </div>
            <span className={`${styles.sub} mono`}>{metrics.memUsedMb} / {metrics.memTotalMb} MB</span>
          </div>

          <div className={styles.statPill}>
            <Activity size={13} />
            <span>GOST</span>
            <span className={`badge ${metrics.gost?.active ? 'success' : 'danger'}`}>
              {metrics.gost?.active ? formatUptime(metrics.gost.uptimeSec ?? metrics.serverUptimeSec, language) : 'OFF'}
            </span>
          </div>

          <div className={styles.statPill}>
            <Shield size={13} />
            <span>nftables</span>
            <span className="badge mono">{metrics.whitelistCount} IP</span>
          </div>
        </div>
      )}
    </section>
  );
}
