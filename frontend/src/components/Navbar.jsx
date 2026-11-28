import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  checkBackendHealth,
  isDemoModeEnabled,
  setDemoModeEnabled,
} from '../services/queueApi';

const NAV_ITEMS = [
  { to: '/', label: 'Patient Registration', end: true },
  { to: '/status', label: 'Queue Status' },
  { to: '/staff', label: 'Staff Dashboard' },
];

/**
 * Top navigation bar for switching between MediQueue screens and viewing API mode.
 */
export default function Navbar() {
  const [demoMode, setDemoMode] = useState(isDemoModeEnabled);
  const [apiStatus, setApiStatus] = useState('checking');

  useEffect(() => {
    let active = true;

    function refreshStatus() {
      const demo = isDemoModeEnabled();
      setDemoMode(demo);
      if (demo) {
        setApiStatus('demo');
        return;
      }

      setApiStatus('checking');
      checkBackendHealth()
        .then(() => {
          if (active) setApiStatus('online');
        })
        .catch(() => {
          if (active) setApiStatus('offline');
        });
    }

    refreshStatus();
    window.addEventListener('mediqueue:demo-mode-changed', refreshStatus);

    return () => {
      active = false;
      window.removeEventListener('mediqueue:demo-mode-changed', refreshStatus);
    };
  }, []);

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <NavLink to="/" className="brand" aria-label="MediQueue Home">
          <span className="brand-icon" aria-hidden="true">
            +
          </span>
          <span className="brand-text">
            <span className="brand-name">MediQueue</span>
            <span className="brand-tagline">Hospital Queue System</span>
          </span>
        </NavLink>

        <nav className="nav-links" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `nav-link${isActive ? ' nav-link-active' : ''}`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="nav-status-group">
          {demoMode ? (
            <button
              type="button"
              className="api-pill api-pill-demo"
              onClick={() => setDemoModeEnabled(false)}
              title="Click to switch back to Live Backend API"
            >
              Demo Mode • Switch to Live
            </button>
          ) : (
            <span className={`api-pill api-pill-${apiStatus}`}>
              {apiStatus === 'checking' && 'API Checking...'}
              {apiStatus === 'online' && 'API Connected'}
              {apiStatus === 'offline' && 'API Offline'}
            </span>
          )}
        </div>
      </div>
    </header>
  );
}
