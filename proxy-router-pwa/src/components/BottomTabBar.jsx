import { NavLink } from 'react-router-dom';
import { Home, Globe, Smartphone, ShieldCheck, Settings } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import styles from './BottomTabBar.module.css';

const TABS = [
  { to: '/',          icon: Home,        labelKey: 'nav.dashboard' },
  { to: '/sites',     icon: Globe,       labelKey: 'nav.sites' },
  { to: '/ios',       icon: Smartphone,  labelKey: 'nav.ios' },
  { to: '/whitelist', icon: ShieldCheck, labelKey: 'nav.whitelist' },
  { to: '/settings',  icon: Settings,    labelKey: 'nav.settings' },
];

export default function BottomTabBar() {
  const { t } = useAppStore();

  return (
    <nav className={styles.tabbar} aria-label="Primary Navigation">
      <div className={styles.inner}>
        {TABS.map(({ to, icon: Icon, labelKey }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `${styles.item} ${isActive ? styles.active : ''}`
            }
          >
            <Icon size={21} strokeWidth={1.9} />
            <span className={styles.label}>{t(labelKey)}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
