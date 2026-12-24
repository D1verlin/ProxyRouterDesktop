import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import appStyles from '../App.module.css';

export default function ActivityLog() {
  const navigate = useNavigate();
  const { state, dispatch, t } = useAppStore();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className={appStyles.pageHeader}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button className="btn-icon" onClick={() => navigate('/settings')} aria-label={t('logs.back')}>
            <ArrowLeft size={18} />
          </button>
          <div>
            <h1 className={appStyles.pageTitle} style={{ fontSize: 20 }}>{t('logs.title')}</h1>
            <p className={appStyles.pageSubtitle}>{t('logs.subtitle')}</p>
          </div>
        </div>
        <button
          className="btn-icon"
          onClick={() => dispatch({ type: 'CLEAR_LOGS' })}
          aria-label={t('logs.clear')}
        >
          <Trash2 size={16} />
        </button>
      </div>

      {state.logs.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', color: 'var(--text-sec)', padding: 28 }}>
          {t('logs.empty')}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {state.logs.map(entry => (
            <div key={entry.id} className="card" style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11 }}>
                <span className={`badge ${entry.level === 'error' ? 'danger' : entry.level === 'info' ? 'success' : ''}`}>
                  {entry.category}
                </span>
                <span className="mono" style={{ color: 'var(--text-hint)' }}>
                  {new Date(entry.ts).toLocaleTimeString()}
                </span>
              </div>
              <div className="mono selectable" style={{ fontSize: 12, color: 'var(--text-primary)', wordBreak: 'break-word' }}>
                {entry.msg}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
