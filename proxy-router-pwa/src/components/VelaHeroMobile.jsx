/**
 * VelaHeroMobile.jsx — Vela Cream & 3D Clay animated hero for iPhone PWA
 */

import { useState, useEffect, useMemo } from 'react';
import { useAppStore } from '../store/useAppStore';
import { clayIcons } from '../assets/clayIcons';
import ClayIcon from './ClayIcon';
import styles from './VelaHeroMobile.module.css';

const IDLE_STATES = [
  { key: 'connect', icon: clayIcons.chat,  tint: '#E9C22E' },
  { key: 'browse',  icon: clayIcons.surf,  tint: '#F2772F' },
  { key: 'work',    icon: clayIcons.work,  tint: '#3FB874' },
  { key: 'route',   icon: clayIcons.route, tint: '#C564C4' },
];

const ACTIVE_STATES = [
  { key: 'protected', icon: clayIcons.work,  tint: '#3FB874' },
  { key: 'streaming', icon: clayIcons.surf,  tint: '#F2772F' },
  { key: 'encrypted', icon: clayIcons.chat,  tint: '#C564C4' },
  { key: 'routing',   icon: clayIcons.route, tint: '#E9C22E' },
];

export default function VelaHeroMobile({ isAuthorized, isAuthorizing, onTintChange }) {
  const { t } = useAppStore();
  const [idx, setIdx] = useState(0);
  const states = useMemo(() => (isAuthorized ? ACTIVE_STATES : IDLE_STATES), [isAuthorized]);

  useEffect(() => {
    setIdx(0);
  }, [isAuthorized]);

  useEffect(() => {
    if (isAuthorizing) return;
    const timer = setInterval(() => {
      setIdx(prev => (prev + 1) % states.length);
    }, 3000);
    return () => clearInterval(timer);
  }, [states.length, isAuthorizing]);

  const current = isAuthorizing
    ? {
        word: t('vela.ticker.connecting'),
        sub: t('vela.ticker.connectingSub'),
        icon: clayIcons.route,
        tint: '#E9C22E',
      }
    : {
        word: t(`vela.ticker.${states[idx]?.key || 'connect'}`),
        sub: t('vela.ticker.staticRow'),
        icon: states[idx]?.icon || clayIcons.chat,
        tint: states[idx]?.tint || '#E9C22E',
      };

  useEffect(() => {
    onTintChange?.(current.tint);
  }, [current.tint, onTintChange]);

  return (
    <div className={styles.hero}>
      <div className={styles.iconWrap} key={current.word}>
        <ClayIcon src={current.icon} size={62} tint={current.tint} />
      </div>
      <h1 className={styles.word} style={{ color: current.tint }} key={`w-${current.word}`}>
        {current.word}
      </h1>
      <p className={styles.sub}>{current.sub}</p>
    </div>
  );
}
