/**
 * MobileGlobe.jsx — Dark Monolith 3D Dot-Matrix Earth Sphere for iPhone PWA
 * Reuses EARTH_DOTS & EARTH_RINGS from Proxy Router Desktop.
 */

import { useEffect, useRef } from 'react';
import { EARTH_DOTS } from '../assets/earthData';
import styles from './MobileGlobe.module.css';

const PRECOMPUTED_DOTS = EARTH_DOTS.map(([lat, lon]) => ({
  nx: Math.cos(lat) * Math.sin(lon),
  ny: Math.sin(lat),
  nz: Math.cos(lat) * Math.cos(lon),
}));

export default function MobileGlobe({ isAuthorized, isAuthorizing, isUnconfigured }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let rafId = 0;
    let rotY = 0.65;
    let pulse = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(220, Math.floor(rect.width * dpr));
      canvas.height = Math.max(220, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const render = () => {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width || 280;
      const h = rect.height || 260;
      const cx = w / 2;
      const cy = h / 2;
      const radius = Math.min(w, h) * 0.41;

      ctx.clearRect(0, 0, w, h);

      rotY += isAuthorizing ? 0.022 : isAuthorized ? 0.0055 : 0.0028;
      pulse += 0.04;

      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const tilt = 0.24;
      const cosX = Math.cos(tilt);
      const sinX = Math.sin(tilt);

      // Subtle sphere atmosphere glow
      const glow = ctx.createRadialGradient(cx, cy, radius * 0.65, cx, cy, radius * 1.18);
      if (isUnconfigured) {
        glow.addColorStop(0, 'rgba(239, 68, 68, 0.14)');
        glow.addColorStop(1, 'rgba(239, 68, 68, 0)');
      } else if (isAuthorized) {
        glow.addColorStop(0, 'rgba(63, 184, 116, 0.16)');
        glow.addColorStop(1, 'rgba(63, 184, 116, 0)');
      } else {
        glow.addColorStop(0, 'rgba(255, 255, 255, 0.07)');
        glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
      }
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.18, 0, Math.PI * 2);
      ctx.fill();

      // Sphere rim
      ctx.strokeStyle = isUnconfigured
        ? 'rgba(239, 68, 68, 0.35)'
        : isAuthorized
          ? 'rgba(63, 184, 116, 0.28)'
          : 'rgba(255, 255, 255, 0.10)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();

      // Render 3D continental dots
      for (let i = 0; i < PRECOMPUTED_DOTS.length; i++) {
        const d = PRECOMPUTED_DOTS[i];
        const x1 = d.nx * cosY - d.nz * sinY;
        const z1 = d.nx * sinY + d.nz * cosY;
        const y2 = d.ny * cosX - z1 * sinX;
        const z2 = d.ny * sinX + z1 * cosX;

        if (z2 < -0.15) continue;

        const sx = cx + x1 * radius;
        const sy = cy - y2 * radius;
        const depth = (z2 + 1) * 0.5;
        const alpha = Math.max(0.08, Math.min(0.95, depth * 0.85));
        const dotSize = 0.9 + depth * 1.1;

        ctx.fillStyle = isUnconfigured
          ? `rgba(239, 68, 68, ${alpha})`
          : isAuthorized
            ? `rgba(220, 255, 235, ${alpha})`
            : `rgba(225, 225, 225, ${alpha * 0.72})`;
        ctx.beginPath();
        ctx.arc(sx, sy, dotSize, 0, Math.PI * 2);
        ctx.fill();
      }

      // Optical routing arc: iPhone (left) -> VPS Proxy (right)
      const p1x = cx - radius * 0.62;
      const p1y = cy + radius * 0.18;
      const p2x = cx + radius * 0.58;
      const p2y = cy - radius * 0.22;
      const cpx = cx;
      const cpy = cy - radius * 0.72;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(p1x, p1y);
      ctx.quadraticCurveTo(cpx, cpy, p2x, p2y);
      ctx.strokeStyle = isAuthorized
        ? 'rgba(63, 184, 116, 0.85)'
        : isAuthorizing
          ? 'rgba(233, 194, 46, 0.85)'
          : 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = isAuthorized ? 2 : 1.3;
      if (!isAuthorized) ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.restore();

      // Animated pulse packet along arc when active/authorizing
      if (isAuthorized || isAuthorizing) {
        const t = (pulse * 0.45) % 1;
        const inv = 1 - t;
        const bx = inv * inv * p1x + 2 * inv * t * cpx + t * t * p2x;
        const by = inv * inv * p1y + 2 * inv * t * cpy + t * t * p2y;
        ctx.fillStyle = isAuthorizing ? '#E9C22E' : '#3FB874';
        ctx.beginPath();
        ctx.arc(bx, by, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Endpoint nodes: iPhone & VPS
      const drawNode = (x, y, label, activeColor) => {
        ctx.fillStyle = '#121212';
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = activeColor;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#E0E0E0';
        ctx.font = '600 11px Inter, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, x, y + 18);
      };

      const nodeColor = isAuthorized ? '#3FB874' : isAuthorizing ? '#E9C22E' : '#FFFFFF';
      drawNode(p1x, p1y, 'iPhone', nodeColor);
      drawNode(p2x, p2y, 'VPS', nodeColor);

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [isAuthorized, isAuthorizing, isUnconfigured]);

  return (
    <div className={styles.wrap}>
      <canvas ref={canvasRef} className={styles.canvas} />
    </div>
  );
}
