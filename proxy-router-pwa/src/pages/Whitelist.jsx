import { useState, useEffect, useCallback } from 'react';
import { ShieldCheck, Plus, Trash2, RefreshCw, AlertCircle } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { listWhitelistIps, addWhitelistIp, removeWhitelistIp, fetchMyIp } from '../services/api';
import appStyles from '../App.module.css';
import styles from './Whitelist.module.css';

export default function Whitelist() {
  const { state, dispatch, t } = useAppStore();
  const { serverConfig, publicIp } = state;

  const [ips, setIps] = useState([]);
  const [manualIp, setManualIp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const token = serverConfig.authToken?.trim();

  const loadList = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const data = await listWhitelistIps(serverConfig.apiUrl, token);
      setIps(Array.isArray(data.ips) ? data.ips : []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [serverConfig.apiUrl, token]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const handleAdd = async (ipToAdd) => {
    if (!token) return;
    setError('');
    setLoading(true);
    try {
      const target = ipToAdd || (await fetchMyIp(serverConfig.apiUrl));
      const res = await addWhitelistIp(serverConfig.apiUrl, token, target);
      if (!ipToAdd) {
        dispatch({ type: 'SET_PUBLIC_IP', payload: res.ip || target });
        dispatch({ type: 'SET_AUTHORIZED', payload: true });
      }
      dispatch({
        type: 'ADD_LOG',
        payload: { category: 'AUTH', level: 'info', msg: `Whitelisted IP ${res.ip || target}` },
      });
      setManualIp('');
      await loadList();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRemove = async (ip) => {
    if (!token) return;
    setError('');
    setLoading(true);
    try {
      await removeWhitelistIp(serverConfig.apiUrl, token, ip);
      dispatch({
        type: 'ADD_LOG',
        payload: { category: 'AUTH', level: 'warn', msg: `Removed IP ${ip} from whitelist` },
      });
      await loadList();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.page}>
      <div className={appStyles.pageHeader}>
        <div>
          <h1 className={appStyles.pageTitle}>{t('whitelist.title')}</h1>
          <p className={appStyles.pageSubtitle}>{t('whitelist.subtitle')}</p>
        </div>
        <button className="btn-icon" onClick={loadList} disabled={loading || !token} aria-label={t('whitelist.refresh')}>
          <RefreshCw size={17} className={loading ? styles.spin : ''} />
        </button>
      </div>

      <button
        className="btn-primary"
        style={{ width: '100%' }}
        onClick={() => handleAdd(publicIp || '')}
        disabled={loading || !token}
      >
        <ShieldCheck size={18} />
        {t('whitelist.addMyIp')} {publicIp ? `(${publicIp})` : ''}
      </button>

      <div className={styles.manualRow}>
        <input
          type="text"
          className="input mono"
          placeholder={t('whitelist.manualPlaceholder')}
          value={manualIp}
          onChange={e => setManualIp(e.target.value)}
        />
        <button
          className="btn-secondary"
          onClick={() => handleAdd(manualIp.trim())}
          disabled={!manualIp.trim() || loading || !token}
        >
          <Plus size={17} />
        </button>
      </div>

      {error && (
        <div className={styles.errBox}>
          <AlertCircle size={15} />
          <span>{error}</span>
        </div>
      )}

      <div className={styles.sectionTitle}>
        {t('whitelist.activeIps')} ({ips.length})
      </div>

      {ips.length === 0 ? (
        <div className={`card ${styles.empty}`}>{t('whitelist.empty')}</div>
      ) : (
        <div className={styles.list}>
          {ips.map(ip => (
            <div key={ip} className={`card ${styles.ipRow}`}>
              <div className={styles.ipLeft}>
                <span className="mono" style={{ fontSize: 15, fontWeight: 600 }}>{ip}</span>
                {ip === publicIp && <span className="badge success">{t('whitelist.currentBadge')}</span>}
              </div>
              <button
                className="btn-icon"
                onClick={() => handleRemove(ip)}
                disabled={loading}
                aria-label={t('whitelist.remove')}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
