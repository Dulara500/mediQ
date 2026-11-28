import { useEffect, useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import { apiRequest } from './api/client';

function HomePage() {
  const [health, setHealth] = useState({ status: 'checking', data: null, error: null });

  useEffect(() => {
    let active = true;

    apiRequest('/health')
      .then((data) => {
        if (active) {
          setHealth({ status: 'connected', data, error: null });
        }
      })
      .catch((err) => {
        if (active) {
          setHealth({ status: 'offline', data: null, error: err.message });
        }
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="container">
      <section className="card">
        <span className="badge">MVP Initialized</span>
        <h1>MediQ</h1>
        <p className="subtitle">
          React + Express starter workspace (database-free MVP setup).
        </p>

        <div className="status-box">
          <div className="status-row">
            <span className="label">Backend API</span>
            <span className={`pill pill-${health.status}`}>
              {health.status === 'checking' && 'Checking...'}
              {health.status === 'connected' && 'Connected'}
              {health.status === 'offline' && 'Offline'}
            </span>
          </div>

          {health.data && (
            <pre className="code-block">{JSON.stringify(health.data, null, 2)}</pre>
          )}
          {health.error && <p className="error-text">{health.error}</p>}
        </div>
      </section>
    </main>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
    </Routes>
  );
}
