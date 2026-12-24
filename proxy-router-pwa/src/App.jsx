import { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AppProvider, useAppStore } from './store/useAppStore';
import BottomTabBar from './components/BottomTabBar';
import Toast from './components/Toast';
import Dashboard from './pages/Dashboard';
import Sites from './pages/Sites';
import IosConnect from './pages/IosConnect';
import Whitelist from './pages/Whitelist';
import Settings from './pages/Settings';
import ActivityLog from './pages/ActivityLog';
import styles from './App.module.css';

function AppShell() {
  const { state, toast } = useAppStore();
  const location = useLocation();
  const [velaTint, setVelaTint] = useState('#E9C22E');

  return (
    <div className={styles.shell}>
      <div className={styles.topSafeMask} aria-hidden="true" />
      <Toast toast={toast} />
      {state.theme === 'vela' && (
        <div className={styles.velaBackdrop} aria-hidden="true">
          <div className={styles.velaBlob1} style={{ backgroundColor: velaTint }} />
          <div className={styles.velaBlob2} style={{ backgroundColor: '#C564C4' }} />
        </div>
      )}

      <main className={styles.viewport}>
        <div key={location.pathname} className={styles.pageTransition}>
          <Routes location={location}>
            <Route path="/" element={<Dashboard onVelaTintChange={setVelaTint} />} />
            <Route path="/sites" element={<Sites />} />
            <Route path="/ios" element={<IosConnect />} />
            <Route path="/whitelist" element={<Whitelist />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/logs" element={<ActivityLog />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </main>

      <BottomTabBar />
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </AppProvider>
  );
}
