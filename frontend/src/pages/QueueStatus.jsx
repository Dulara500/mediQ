import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Alert from '../components/Alert';
import LoadingSpinner from '../components/LoadingSpinner';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import {
  STORAGE_KEYS,
  formatArrivalTime,
  formatPatientType,
  formatWaitTime,
} from '../constants/queue';
import {
  cancelQueueEntry,
  getPatientQueueStatus,
  setDemoModeEnabled,
} from '../services/queueApi';

export default function QueueStatus() {
  const { id: routeId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialId =
    routeId ||
    searchParams.get('id') ||
    localStorage.getItem(STORAGE_KEYS.LAST_PATIENT_ID) ||
    '';

  const [lookupId, setLookupId] = useState(initialId);
  const [activeId, setActiveId] = useState(initialId);
  const [patient, setPatient] = useState(null);
  const [currentServing, setCurrentServing] = useState(null);
  const [loading, setLoading] = useState(Boolean(initialId));
  const [cancelling, setCancelling] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [error, setError] = useState('');
  const [backendUnavailable, setBackendUnavailable] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  const fetchStatus = useCallback(async (targetId) => {
    const cleanId = String(targetId || '').trim();
    if (!cleanId) return;

    setLoading(true);
    setError('');
    setBackendUnavailable(false);
    setConfirmCancel(false);

    try {
      const result = await getPatientQueueStatus(cleanId);
      setPatient(result.patient);
      setCurrentServing(result.currentPatient);
      if (result.patient?.id) {
        localStorage.setItem(
          STORAGE_KEYS.LAST_PATIENT_ID,
          String(result.patient.id)
        );
      }
      setLastUpdated(new Date());
    } catch (err) {
      setError(err.message || 'Failed to fetch queue status.');
      setBackendUnavailable(Boolean(err.isUnavailable));
      setPatient(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const urlId = routeId || searchParams.get('id');
    const target = urlId || initialId;
    if (urlId) {
      setLookupId(urlId);
      setActiveId(urlId);
    }
    if (target) {
      fetchStatus(target);
    }

    function handleDemoToggle() {
      if (target) fetchStatus(target);
    }

    window.addEventListener('mediqueue:demo-mode-changed', handleDemoToggle);
    return () => {
      window.removeEventListener('mediqueue:demo-mode-changed', handleDemoToggle);
    };
  }, [routeId, searchParams, initialId, fetchStatus]);

  function handleLookupSubmit(event) {
    event.preventDefault();
    const trimmed = lookupId.trim();
    if (!trimmed) {
      setError('Please enter your Patient ID to check queue status.');
      return;
    }
    setActiveId(trimmed);
    navigate(`/status/${encodeURIComponent(trimmed)}`);
  }

  async function handleCancelEntry() {
    if (!patient?.id) return;
    setCancelling(true);
    setError('');
    try {
      await cancelQueueEntry(patient.id);
      await fetchStatus(patient.id);
    } catch (err) {
      setError(err.message || 'Unable to cancel queue entry.');
      setBackendUnavailable(Boolean(err.isUnavailable));
    } finally {
      setCancelling(false);
    }
  }

  const canCancel =
    patient && ['waiting', 'called'].includes(String(patient.status).toLowerCase());

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Patient Queue Status</h1>
          <p className="page-subtitle">
            Look up your current queue position, waiting estimate, and live hospital progress.
          </p>
        </div>
        <Link to="/" className="btn btn-secondary">
          New Registration
        </Link>
      </div>

      <section className="card">
        <form className="lookup-form" onSubmit={handleLookupSubmit} noValidate>
          <div className="lookup-input-group">
            <label htmlFor="queue-lookup-id" className="form-label">
              Patient ID
            </label>
            <div className="lookup-row">
              <input
                id="queue-lookup-id"
                type="text"
                className="form-input"
                placeholder="Enter your Patient ID (e.g., MQ-103 or UUID)"
                value={lookupId}
                onChange={(e) => {
                  setLookupId(e.target.value);
                  if (error) {
                    setError('');
                    setBackendUnavailable(false);
                  }
                }}
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={loading}
              >
                {loading && activeId === lookupId.trim() ? (
                  <LoadingSpinner label="Checking..." />
                ) : (
                  'Check Status'
                )}
              </button>
              {activeId && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => fetchStatus(activeId)}
                  disabled={loading}
                >
                  Refresh
                </button>
              )}
            </div>
          </div>
        </form>
      </section>

      {error && (
        <Alert
          variant="error"
          title="Unable to load queue status"
          action={
            <div className="row-actions">
              {activeId && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => fetchStatus(activeId)}
                  disabled={loading}
                >
                  Retry
                </button>
              )}
              {backendUnavailable && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setDemoModeEnabled(true)}
                >
                  Try Offline Demo
                </button>
              )}
            </div>
          }
        >
          {error}
        </Alert>
      )}

      {loading && !patient && (
        <section className="card loading-card">
          <LoadingSpinner label="Fetching your queue details..." size="lg" />
        </section>
      )}

      {!loading && !patient && !error && (
        <section className="card empty-state">
          <h2 className="card-title">No Queue Entry Selected</h2>
          <p className="card-description">
            Enter your Patient ID above or register as a new patient to receive a queue number.
          </p>
          <Link to="/" className="btn btn-primary">
            Register for Queue
          </Link>
        </section>
      )}

      {patient && (
        <>
          {patient.status === 'called' && (
            <Alert variant="info" title="You are being called!">
              Queue number <strong>{patient.queueNumber}</strong> has been called. Please
              proceed to the <strong>{patient.department}</strong> consultation desk now.
            </Alert>
          )}

          {patient.status === 'in_progress' && (
            <Alert variant="success" title="Consultation in progress">
              Your consultation in <strong>{patient.department}</strong> is currently underway.
            </Alert>
          )}

          {patient.status === 'completed' && (
            <Alert variant="success" title="Consultation completed">
              Thank you for visiting MediQueue. Your consultation has been marked completed.
            </Alert>
          )}

          {patient.status === 'cancelled' && (
            <Alert variant="warning" title="Queue entry cancelled">
              This queue entry has been cancelled. Please register again if you still need a consultation.
            </Alert>
          )}

          <section className="card card-elevated status-hero-card">
            <div className="ticket-header">
              <div>
                <span className="ticket-eyebrow">{patient.department}</span>
                <h2 className="ticket-title">{patient.name}</h2>
                <p className="field-hint">
                  Patient ID: <code>{patient.id}</code> • {formatPatientType(patient.type)} •
                  Arrived at {formatArrivalTime(patient.arrivalTime)}
                </p>
              </div>
              <div className="status-header-actions">
                <StatusBadge status={patient.status} />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => fetchStatus(patient.id)}
                  disabled={loading}
                >
                  {loading ? <LoadingSpinner label="Refreshing..." /> : 'Refresh Status'}
                </button>
              </div>
            </div>

            <div className="stats-grid">
              <StatCard
                label="Queue Number"
                value={patient.queueNumber || '—'}
                hint="Show this at the counter"
                accent="primary"
              />
              <StatCard
                label="Patients Ahead"
                value={
                  patient.status === 'completed' || patient.status === 'cancelled'
                    ? '0'
                    : patient.patientsAhead ?? 0
                }
                hint="Active patients before you"
                accent="warning"
              />
              <StatCard
                label="Estimated Wait Time"
                value={
                  patient.status === 'completed' || patient.status === 'cancelled'
                    ? '—'
                    : formatWaitTime(patient.estimatedWaitingTime)
                }
                hint="Approximate estimate"
                accent="teal"
              />
              <StatCard
                label="Now Serving"
                value={
                  currentServing
                    ? currentServing.queueNumber || currentServing.name
                    : 'None active'
                }
                hint={
                  currentServing
                    ? `${currentServing.department || 'Clinic'}${
                        currentServing.name ? ` • ${currentServing.name}` : ''
                      }`
                    : 'Waiting for next call'
                }
                accent="success"
              />
            </div>

            <Alert variant="warning" title="Please note on waiting times">
              Estimated waiting times are approximate and may change depending on consultation
              complexity, emergency triage, or appointment check-ins.
            </Alert>

            <div className="status-footer-bar">
              <span className="field-hint">
                {lastUpdated
                  ? `Last refreshed at ${lastUpdated.toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}`
                  : 'Click Refresh Status to check for updates.'}
              </span>

              {canCancel &&
                (confirmCancel ? (
                  <div className="row-actions">
                    <button
                      type="button"
                      className="btn btn-danger-outline btn-sm"
                      onClick={handleCancelEntry}
                      disabled={cancelling || loading}
                    >
                      {cancelling ? (
                        <LoadingSpinner label="Cancelling..." />
                      ) : (
                        'Confirm Cancel'
                      )}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setConfirmCancel(false)}
                      disabled={cancelling}
                    >
                      Keep Entry
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="btn btn-danger-outline btn-sm"
                    onClick={() => setConfirmCancel(true)}
                    disabled={cancelling || loading}
                  >
                    Cancel Queue Entry
                  </button>
                ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
