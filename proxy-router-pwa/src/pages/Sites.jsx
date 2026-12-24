import { useState, useMemo } from 'react';
import { Search, Plus, X, Check, Sparkles, RefreshCw, AlertTriangle } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import appStyles from '../App.module.css';
import styles from './Sites.module.css';

const CATEGORIES = ['All', 'Google AI', 'OpenAI', 'Anthropic', 'Inference', 'Generative'];

const KNOWN_BUNDLES = [
  { name: 'Discord', match: ['discord'], domains: ['discord.com', 'discord.gg', 'discordapp.com', 'discord.media'] },
  { name: 'Notion', match: ['notion'], domains: ['notion.so', 'notion.site', 'notion-static.com'] },
  { name: 'Spotify', match: ['spotify'], domains: ['spotify.com', 'scdn.co', 'spotifycdn.com'] },
  { name: 'Twitter / X', match: ['twitter', 'x.com'], domains: ['x.com', 'twitter.com', 'twimg.com', 't.co'] },
  { name: 'Instagram', match: ['instagram', 'insta'], domains: ['instagram.com', 'cdninstagram.com', 'fbcdn.net'] },
  { name: 'YouTube', match: ['youtube', 'youtu'], domains: ['youtube.com', 'youtu.be', 'googlevideo.com', 'ytimg.com'] },
  { name: 'Figma', match: ['figma'], domains: ['figma.com', 'figmasite.com'] },
];

export default function Sites() {
  const { state, dispatch, t } = useAppStore();
  const { presetSites, customDomains, rulesSyncStatus, serverConfig } = state;

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');

  const cleanQuery = query.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  const looksLikeDomain = /^[a-z0-9.-]+\.[a-z]{2,}$/.test(cleanQuery);

  const matchedBundle = useMemo(() => {
    if (!cleanQuery || cleanQuery.length < 3) return null;
    return KNOWN_BUNDLES.find(b => b.match.some(m => cleanQuery.includes(m))) || null;
  }, [cleanQuery]);

  const filteredPresets = useMemo(() => {
    return presetSites.filter(site => {
      if (category !== 'All' && site.category !== category) return false;
      if (!cleanQuery) return true;
      return (
        site.label.toLowerCase().includes(cleanQuery) ||
        site.host.toLowerCase().includes(cleanQuery) ||
        site.desc.toLowerCase().includes(cleanQuery)
      );
    });
  }, [presetSites, category, cleanQuery]);

  const handleAddDomain = (domain) => {
    if (!domain) return;
    dispatch({ type: 'ADD_CUSTOM_DOMAIN', payload: domain });
    setQuery('');
  };

  const handleAddBundle = (bundle) => {
    bundle.domains.forEach(d => dispatch({ type: 'ADD_CUSTOM_DOMAIN', payload: d }));
    setQuery('');
  };

  const hasToken = Boolean(serverConfig.authToken?.trim());

  return (
    <div className={styles.page}>
      <div className={appStyles.pageHeader}>
        <div>
          <h1 className={appStyles.pageTitle}>{t('sites.title')}</h1>
          <p className={appStyles.pageSubtitle}>{t('sites.subtitle')}</p>
        </div>
      </div>

      {/* Sync status pill */}
      <div className={styles.syncRow}>
        {!hasToken ? (
          <span className="badge">{t('sites.localOnly')}</span>
        ) : rulesSyncStatus === 'syncing' ? (
          <span className="badge">
            <RefreshCw size={12} className={styles.spin} />
            {t('sites.syncing')}
          </span>
        ) : rulesSyncStatus === 'error' ? (
          <span className="badge danger">
            <AlertTriangle size={12} />
            {t('sites.syncError')}
          </span>
        ) : (
          <span className="badge success">
            <Check size={12} />
            {t('sites.synced')}
          </span>
        )}
      </div>

      {/* Search & Add Domain */}
      <div className={styles.searchWrap}>
        <Search size={16} className={styles.searchIcon} />
        <input
          type="text"
          className={`input ${styles.searchInput}`}
          placeholder={t('sites.searchPlaceholder')}
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && looksLikeDomain) handleAddDomain(cleanQuery);
          }}
        />
        {looksLikeDomain && (
          <button className={styles.addInlineBtn} onClick={() => handleAddDomain(cleanQuery)}>
            <Plus size={16} />
          </button>
        )}
      </div>

      {/* Smart Bundle Suggestion */}
      {matchedBundle && (
        <button className={`card ${styles.bundleCard}`} onClick={() => handleAddBundle(matchedBundle)}>
          <Sparkles size={16} />
          <div className={styles.bundleText}>
            <strong>{t('sites.bundleSuggest')}: {matchedBundle.name}</strong>
            <span className="mono">{matchedBundle.domains.join(', ')}</span>
          </div>
          <Plus size={18} />
        </button>
      )}

      {/* Custom Domains Section */}
      {customDomains.length > 0 && (
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>{t('sites.customDomains')} ({customDomains.length})</h2>
          <div className={styles.chipGrid}>
            {customDomains.map(domain => (
              <span key={domain} className={styles.domainChip}>
                <span className="mono">{domain}</span>
                <button
                  className={styles.chipDel}
                  onClick={() => dispatch({ type: 'REMOVE_CUSTOM_DOMAIN', payload: domain })}
                  aria-label={`Remove ${domain}`}
                >
                  <X size={13} />
                </button>
              </span>
            ))}
          </div>
        </section>
      )}

      {/* Category Pills */}
      <div className={styles.catRow}>
        {CATEGORIES.map(cat => (
          <button
            key={cat}
            className={`${styles.catPill} ${category === cat ? styles.catActive : ''}`}
            onClick={() => setCategory(cat)}
          >
            {cat === 'All' ? t('sites.all') : cat}
          </button>
        ))}
      </div>

      {/* Preset Sites List */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>{t('sites.presetServices')}</h2>
        <div className={styles.list}>
          {filteredPresets.map(site => (
            <div key={site.id} className={`card ${styles.siteRow}`}>
              <div className={styles.siteInfo}>
                <div className={styles.siteName}>{site.label}</div>
                <div className={`${styles.siteHost} mono`}>{site.host}</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={site.enabled}
                className={`ios-switch ${site.enabled ? 'on' : ''}`}
                onClick={() => dispatch({ type: 'TOGGLE_PRESET_SITE', payload: site.id })}
              />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
