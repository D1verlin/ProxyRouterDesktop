import { useState, useEffect, useCallback, useRef } from 'react';
import { ShieldCheck, Plus, Trash2, RefreshCw, AlertCircle, Sparkles, ArrowDown } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import {
  listWhitelistIps,
  addWhitelistIp,
  removeWhitelistIp,
  pruneWhitelistIps,
  fetchMyIp,
} from '../services/api';
import appStyles from '../App.module.css';
import styles from './Whitelist.module.css';

export default function Whitelist() {
  const { state, dispatch, t, showToast } = useAppStore();
  const { serverConfig, publicIp, language } = state;

  const [ips, setIps] = useState([]);
  const [manualIp, setManualIp] = useState('');
  const [loading, setLoading] = useState(false);
  const [pruning, setPruning] = useState(false);
  const [error, setError] = useState('');
  const [pullDist, setPullDist] = useState(0);
  const [swipedIp, setSwipedIp] = useState('');
  const touchStartYRef = useRef(0);
  const rowTouchRef = useRef({ ip: '', x: 0, y: 0 });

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
      showToast(
        language === 'ru' ? `IP ${res.ip || target} добавлен` : `IP ${res.ip || target} added`,
        'success'
      );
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
      showToast(language === 'ru' ? `IP ${ip} удалён` : `IP ${ip} removed`, 'info');
      await loadList();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handlePrune = async () => {
    if (!token || pruning) return;
    setError('');
    setPruning(true);
    try {
      const keep = publicIp || (await fetchMyIp(serverConfig.apiUrl));
      const res = await pruneWhitelistIps(serverConfig.apiUrl, token, keep);
      setIps(Array.isArray(res.ips) ? res.ips : [keep]);
      dispatch({ type: 'SET_PUBLIC_IP', payload: res.kept || keep });
      dispatch({ type: 'SET_AUTHORIZED', payload: true });
      dispatch({
        type: 'ADD_LOG',
        payload: {
          category: 'AUTH',
          level: 'info',
          msg: `Pruned ${res.removedCount} old IPs, kept ${res.kept || keep}`,
        },
      });
      showToast(
        language === 'ru'
          ? `Удалено старых IP: ${res.removedCount}`
          : `Removed ${res.removedCount} old IPs`,
        'success'
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setPruning(false);
    }
  };

  const handleTouchStart = (e) => {
    touchStartYRef.current = window.scrollY <= 0 ? e.touches[0].clientY : 0;
  };
  const handleTouchMove = (e) => {
    if (!touchStartYRef.current) return;
    const dy = e.touches[0].clientY - touchStartYRef.current;
    if (dy > 0 && dy < 110) setPullDist(dy);
  };
  const handleTouchEnd = () => {
    if (pullDist > 58) loadList();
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
      {pullDist > 16 && (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-sec)' }}>
          <ArrowDown size={13} style={{ transform: pullDist > 58 ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />
          <span>{language === 'ru' ? 'Обновить список' : 'Refresh list'}</span>
        </div>
      )}

      <div className={appStyles.pageHeader}>
        <div>
          <h1 className={appStyles.pageTitle}>{t('whitelist.title')}</h1>
          <p className={appStyles.pageSubtitle}>{t('whitelist.subtitle')}</p>
        </div>
        <button className="btn-icon" onClick={loadList} disabled={loading || !token} aria-label={t('whitelist.refresh')}>
          <RefreshCw size={16} className={loading ? styles.spin : ''} />
        </button>
      </div>

      <button
        className="btn-primary"
        style={{ width: '100%' }}
        onClick={() => handleAdd(publicIp || '')}
        disabled={loading || !token}
      >
        <ShieldCheck size={17} />
        {t('whitelist.addMyIp')} {publicIp ? `(${publicIp})` : ''}
      </button>

      {ips.length > 1 && token && (
        <button
          className="btn-secondary"
          style={{ width: '100%' }}
          onClick={handlePrune}
          disabled={pruning || loading}
        >
          <Sparkles size={15} />
          {pruning
            ? (language === 'ru' ? 'Очистка...' : 'Cleaning...')
            : (language === 'ru'
                ? `Оставить только текущий IP (удалить ${ips.length - (ips.includes(publicIp) ? 1 : 0)})`
                : `Keep only current IP (prune ${ips.length - (ips.includes(publicIp) ? 1 : 0)})`)}
        </button>
      )}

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
          {ips.map(ip => {
            const isOpen = swipedIp === ip;
            return (
              <div key={ip} className={styles.swipeWrap}>
                <button
                  className={styles.swipeDeleteBtn}
                  onClick={() => {
                    setSwipedIp('');
                    handleRemove(ip);
                  }}
                  disabled={loading}
                >
                  <Trash2 size={15} />
                  <span>{t('whitelist.remove')}</span>
                </button>
                <div
                  className={`card ${styles.ipRow} ${isOpen ? styles.ipRowSwiped : ''}`}
                  onTouchStart={e => {
                    rowTouchRef.current = { ip, x: e.touches[0].clientX, y: e.touches[0].clientY };
                  }}
                  onTouchEnd={e => {
                    const dx = e.changedTouches[0].clientX - rowTouchRef.current.x;
                    const dy = Math.abs(e.changedTouches[0].clientY - rowTouchRef.current.y);
                    if (dy < 30 && dx < -42) setSwipedIp(ip);
                    else if (dx > 28 && isOpen) setSwipedIp('');
                  }}
                  onClick={() => { if (isOpen) setSwipedIp(''); }}
                >
                  <div className={styles.ipLeft}>
                    <span className="mono" style={{ fontSize: 14, fontWeight: 600 }}>{ip}</span>
                    {ip === publicIp && <span className="badge success">{t('whitelist.currentBadge')}</span>}
                  </div>
                  <button
                    className="btn-icon"
                    onClick={e => {
                      e.stopPropagation();
                      handleRemove(ip);
                    }}
                    disabled={loading}
                    aria-label={t('whitelist.remove')}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
