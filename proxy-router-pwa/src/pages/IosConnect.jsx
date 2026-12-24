import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Copy,
  Check,
  QrCode,
  Download,
  ExternalLink,
  Wifi,
  Smartphone,
  Zap,
  Shield,
  AlertCircle,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import {
  buildPacUrl,
  buildSubUrl,
  buildShortcutUrl,
  buildDohProfileUrl,
  buildWifiPacProfileUrl,
  buildSingboxImportUri,
  buildKaringImportUri,
  buildStashImportUri,
  buildShadowrocketNodeUri,
  triggerQuickWhitelist,
} from '../services/api';
import QrModal from '../components/QrModal';
import appStyles from '../App.module.css';
import styles from './IosConnect.module.css';

const DOH_LIST = [
  { id: 'cloudflare', name: 'Cloudflare', addr: '1.1.1.1', desc: 'Fastest global DoH' },
  { id: 'adguard',    name: 'AdGuard DNS', addr: '94.140.14.14', desc: 'DoH + System AdBlock' },
  { id: 'google',     name: 'Google DNS', addr: '8.8.8.8', desc: 'High availability DoH' },
  { id: 'quad9',      name: 'Quad9', addr: '9.9.9.9', desc: 'Malware blocking DoH' },
];

export default function IosConnect() {
  const navigate = useNavigate();
  const { state, dispatch, t, showToast } = useAppStore();
  const { serverConfig, language } = state;

  const [tab, setTab] = useState('pac'); // 'pac' | 'apps' | 'shortcuts' | 'dns'
  const [copiedKey, setCopiedKey] = useState('');
  const [wifiSsid, setWifiSsid] = useState('');
  const [qrState, setQrState] = useState({ title: '', value: '' });
  const [shortcutResult, setShortcutResult] = useState(null);
  const [testingShortcut, setTestingShortcut] = useState(false);

  const token = serverConfig.authToken?.trim();
  const apiUrl = serverConfig.apiUrl;

  const pacUrl = buildPacUrl(apiUrl, token);
  const clashUrl = buildSubUrl(apiUrl, token, 'clash');
  const singboxUrl = buildSubUrl(apiUrl, token, 'singbox');
  const singboxImportUri = buildSingboxImportUri(singboxUrl);
  const karingImportUri = buildKaringImportUri(clashUrl);
  const stashImportUri = buildStashImportUri(clashUrl);
  const srRulesUrl = buildSubUrl(apiUrl, token, 'shadowrocket');
  const srNodeUri = buildShadowrocketNodeUri(serverConfig);
  const shortcutUrl = buildShortcutUrl(apiUrl, token);

  const copyText = (key, text) => {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    showToast(t('dashboard.copied'), 'success');
    setTimeout(() => setCopiedKey(''), 1700);
  };

  const handleTestShortcut = async () => {
    if (!token || testingShortcut) return;
    setTestingShortcut(true);
    setShortcutResult(null);
    try {
      const res = await triggerQuickWhitelist(apiUrl, token);
      setShortcutResult({ ok: true, text: res.message || `IP ${res.ip} OK` });
      dispatch({ type: 'SET_AUTHORIZED', payload: true });
      dispatch({
        type: 'ADD_LOG',
        payload: { category: 'SHORTCUT', level: 'info', msg: `Quick whitelist OK: ${res.ip}` },
      });
    } catch (err) {
      setShortcutResult({ ok: false, text: err.message });
    } finally {
      setTestingShortcut(false);
    }
  };

  return (
    <div className={styles.page}>
      <div className={appStyles.pageHeader}>
        <div>
          <h1 className={appStyles.pageTitle}>{t('ios.title')}</h1>
          <p className={appStyles.pageSubtitle}>{t('ios.subtitle')}</p>
        </div>
      </div>

      {/* Segmented Control */}
      <div className={styles.segment}>
        <button className={`${styles.segBtn} ${tab === 'pac' ? styles.segActive : ''}`} onClick={() => setTab('pac')}>
          <Wifi size={14} /> {t('ios.tabPac')}
        </button>
        <button className={`${styles.segBtn} ${tab === 'apps' ? styles.segActive : ''}`} onClick={() => setTab('apps')}>
          <Smartphone size={14} /> {t('ios.tabApps')}
        </button>
        <button className={`${styles.segBtn} ${tab === 'shortcuts' ? styles.segActive : ''}`} onClick={() => setTab('shortcuts')}>
          <Zap size={14} /> {t('ios.tabShortcuts')}
        </button>
        <button className={`${styles.segBtn} ${tab === 'dns' ? styles.segActive : ''}`} onClick={() => setTab('dns')}>
          <Shield size={14} /> {t('ios.tabDns')}
        </button>
      </div>

      {!token && tab !== 'dns' && (
        <div className={`card ${styles.warnCard}`}>
          <AlertCircle size={18} />
          <div style={{ flex: 1 }}>
            <p>{t('ios.needConfig')}</p>
            <button className="btn-primary" style={{ marginTop: 10, width: '100%' }} onClick={() => navigate('/settings')}>
              {t('dashboard.notConfigured')}
            </button>
          </div>
        </div>
      )}

      {/* TAB 1: Wi-Fi PAC */}
      {tab === 'pac' && token && (
        <div className={styles.stack}>
          <div className={`card ${styles.block}`}>
            <h2 className={styles.blockTitle}>{t('ios.pacTitle')}</h2>
            <p className={styles.blockDesc}>{t('ios.pacDesc')}</p>
            <div className={`${styles.urlBox} mono selectable`}>{pacUrl}</div>
            <div className={styles.btnRow}>
              <button className="btn-primary" style={{ flex: 1 }} onClick={() => copyText('pac', pacUrl)}>
                {copiedKey === 'pac' ? <Check size={16} /> : <Copy size={16} />}
                {copiedKey === 'pac' ? t('dashboard.copied') : t('ios.copyUrl')}
              </button>
              <button
                className="btn-secondary"
                onClick={() => setQrState({ title: t('ios.pacTitle'), value: pacUrl })}
              >
                <QrCode size={16} />
              </button>
            </div>
          </div>

          <div className={`card ${styles.block}`}>
            <h3 className={styles.stepsTitle}>
              {language === 'ru' ? 'Автоустановка Wi-Fi + PAC (.mobileconfig)' : '1-Tap Wi-Fi + PAC Profile (.mobileconfig)'}
            </h3>
            <p className={styles.blockDesc}>
              {language === 'ru'
                ? 'Укажите имя (SSID) вашей домашней Wi-Fi сети, чтобы скачать iOS-профиль с уже прописанным PAC URL.'
                : 'Enter your Wi-Fi SSID to generate a native iOS profile with your PAC URL pre-configured.'}
            </p>
            <div className={styles.btnRow}>
              <input
                type="text"
                className="input"
                style={{ flex: 1 }}
                placeholder={language === 'ru' ? 'Имя Wi-Fi (SSID), напр. Home_5G' : 'Wi-Fi SSID, e.g. Home_5G'}
                value={wifiSsid}
                onChange={e => setWifiSsid(e.target.value)}
              />
              {wifiSsid.trim() ? (
                <a
                  className="btn-primary"
                  style={{ textDecoration: 'none' }}
                  href={buildWifiPacProfileUrl(apiUrl, token, wifiSsid)}
                >
                  <Download size={15} /> {language === 'ru' ? 'Профиль' : 'Profile'}
                </a>
              ) : (
                <button className="btn-primary" disabled>
                  <Download size={15} /> {language === 'ru' ? 'Профиль' : 'Profile'}
                </button>
              )}
            </div>
          </div>

          <div className={`card ${styles.block}`}>
            <h3 className={styles.stepsTitle}>{t('ios.pacStepsTitle')}</h3>
            <ol className={styles.stepsList}>
              <li>{t('ios.pacStep1')}</li>
              <li>{t('ios.pacStep2')}</li>
              <li>{t('ios.pacStep3')}</li>
              <li>{t('ios.pacStep4')}</li>
            </ol>
          </div>
        </div>
      )}

      {/* TAB 2: iOS Apps (Sing-box, Karing/Stash/Clash, Shadowrocket) */}
      {tab === 'apps' && token && (
        <div className={styles.stack}>
          <p className={styles.introNote}>{t('ios.appsDesc')}</p>

          {/* Sing-box (Free in App Store — 1-tap Remote Profile) */}
          <div className={`card ${styles.block}`}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <h2 className={styles.blockTitle}>{t('ios.singboxTitle')}</h2>
              <span className="badge success">{language === 'ru' ? 'Бесплатный · LTE' : 'Free · LTE'}</span>
            </div>
            <div className={`${styles.urlBox} mono selectable`}>{singboxUrl}</div>
            <div className={styles.btnRow}>
              <a className="btn-primary" style={{ flex: 1, textDecoration: 'none' }} href={singboxImportUri}>
                <ExternalLink size={15} /> {language === 'ru' ? 'Импорт в sing-box' : 'Open in sing-box'}
              </a>
              <a className="btn-secondary" href={`${singboxUrl}?download=1`} download="proxy-router-singbox.json" aria-label="Download JSON">
                <Download size={15} />
              </a>
              <button className="btn-secondary" onClick={() => copyText('singbox', singboxUrl)} aria-label="Copy">
                {copiedKey === 'singbox' ? <Check size={15} /> : <Copy size={15} />}
              </button>
              <button
                className="btn-secondary"
                onClick={() => setQrState({ title: t('ios.singboxTitle'), value: singboxUrl })}
                aria-label="QR"
              >
                <QrCode size={15} />
              </button>
            </div>
          </div>

          {/* Karing / Stash / Clash YAML */}
          <div className={`card ${styles.block}`}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <h2 className={styles.blockTitle}>Karing / Stash / Clash (YAML)</h2>
              <span className="badge">LTE + Wi-Fi</span>
            </div>
            <div className={`${styles.urlBox} mono selectable`}>{clashUrl}</div>
            <div className={styles.btnRow}>
              <a className="btn-primary" style={{ flex: 1, textDecoration: 'none' }} href={karingImportUri}>
                <ExternalLink size={15} /> Karing
              </a>
              <a className="btn-secondary" style={{ textDecoration: 'none' }} href={stashImportUri}>
                <ExternalLink size={15} /> Stash
              </a>
              <a className="btn-secondary" href={`${clashUrl}?download=1`} download="proxy-router-clash.yaml" aria-label="Download YAML">
                <Download size={15} />
              </a>
              <button className="btn-secondary" onClick={() => copyText('clash', clashUrl)} aria-label="Copy">
                {copiedKey === 'clash' ? <Check size={15} /> : <Copy size={15} />}
              </button>
              <button
                className="btn-secondary"
                onClick={() => setQrState({ title: t('ios.clashTitle'), value: clashUrl })}
                aria-label="QR"
              >
                <QrCode size={15} />
              </button>
            </div>
          </div>

          {/* Shadowrocket Node */}
          <div className={`card ${styles.block}`}>
            <h2 className={styles.blockTitle}>{t('ios.srNodeTitle')}</h2>
            <div className={`${styles.urlBox} mono selectable`}>{srNodeUri}</div>
            <div className={styles.btnRow}>
              <a className="btn-secondary" style={{ flex: 1, textDecoration: 'none' }} href={srNodeUri}>
                <ExternalLink size={15} /> Shadowrocket
              </a>
              <button className="btn-secondary" onClick={() => copyText('srNode', srNodeUri)} aria-label="Copy">
                {copiedKey === 'srNode' ? <Check size={15} /> : <Copy size={15} />}
              </button>
              <button
                className="btn-secondary"
                onClick={() => setQrState({ title: t('ios.srNodeTitle'), value: srNodeUri })}
                aria-label="QR"
              >
                <QrCode size={15} />
              </button>
            </div>
          </div>

          {/* Shadowrocket .conf */}
          <div className={`card ${styles.block}`}>
            <h2 className={styles.blockTitle}>{t('ios.srRulesTitle')}</h2>
            <div className={`${styles.urlBox} mono selectable`}>{srRulesUrl}</div>
            <div className={styles.btnRow}>
              <button className="btn-secondary" style={{ flex: 1 }} onClick={() => copyText('srRules', srRulesUrl)}>
                {copiedKey === 'srRules' ? <Check size={15} /> : <Copy size={15} />}
                {copiedKey === 'srRules' ? t('dashboard.copied') : t('ios.copyUrl')}
              </button>
              <a className="btn-secondary" href={`${srRulesUrl}?download=1`} download="proxy-router-shadowrocket.conf">
                <Download size={15} />
              </a>
              <button
                className="btn-secondary"
                onClick={() => setQrState({ title: t('ios.srRulesTitle'), value: srRulesUrl })}
              >
                <QrCode size={15} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Apple Shortcuts */}
      {tab === 'shortcuts' && token && (
        <div className={styles.stack}>
          <div className={`card ${styles.block}`}>
            <h2 className={styles.blockTitle}>{t('ios.shortcutsTitle')}</h2>
            <p className={styles.blockDesc}>{t('ios.shortcutsDesc')}</p>
            <div className={`${styles.urlBox} mono selectable`}>{shortcutUrl}</div>
            <div className={styles.btnRow}>
              <button className="btn-primary" style={{ flex: 1 }} onClick={() => copyText('shortcut', shortcutUrl)}>
                {copiedKey === 'shortcut' ? <Check size={16} /> : <Copy size={16} />}
                {copiedKey === 'shortcut' ? t('dashboard.copied') : t('ios.copyUrl')}
              </button>
              <button className="btn-secondary" onClick={handleTestShortcut} disabled={testingShortcut}>
                <Zap size={16} /> {t('ios.testShortcut')}
              </button>
            </div>
            {shortcutResult && (
              <div className={`badge ${shortcutResult.ok ? 'success' : 'danger'}`} style={{ marginTop: 4 }}>
                {shortcutResult.text}
              </div>
            )}
          </div>

          <div className={`card ${styles.block}`}>
            <ol className={styles.stepsList}>
              <li>{t('ios.shortcutsStep1')}</li>
              <li>{t('ios.shortcutsStep2')}</li>
              <li>{t('ios.shortcutsStep3')}</li>
              <li>{t('ios.shortcutsStep4')}</li>
            </ol>
          </div>
        </div>
      )}

      {/* TAB 4: DoH DNS .mobileconfig */}
      {tab === 'dns' && (
        <div className={styles.stack}>
          <div className={`card ${styles.block}`}>
            <h2 className={styles.blockTitle}>{t('ios.dnsTitle')}</h2>
            <p className={styles.blockDesc}>{t('ios.dnsDesc')}</p>
            <p className={styles.dnsNote}>{t('ios.dnsInstallNote')}</p>
          </div>

          {DOH_LIST.map(item => (
            <div key={item.id} className={`card ${styles.dnsRow}`}>
              <div className={styles.dnsInfo}>
                <div className={styles.dnsName}>{item.name}</div>
                <div className={styles.dnsMeta}>
                  <span className="mono">{item.addr}</span> · {item.desc}
                </div>
              </div>
              <a
                className="btn-primary"
                style={{ minHeight: 38, padding: '0 14px', fontSize: 13, textDecoration: 'none' }}
                href={buildDohProfileUrl(apiUrl, item.id)}
              >
                <Download size={14} /> {t('ios.installProfile')}
              </a>
            </div>
          ))}
        </div>
      )}

      <QrModal
        title={qrState.title}
        value={qrState.value}
        onClose={() => setQrState({ title: '', value: '' })}
      />
    </div>
  );
}
