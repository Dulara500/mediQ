import { useCallback, useEffect, useMemo, useState } from 'react';
import Alert from '../components/Alert';
import LoadingSpinner from '../components/LoadingSpinner';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import {
  DEPARTMENTS,
  formatArrivalTime,
  formatPatientType,
  formatWaitTime,
} from '../constants/queue';
import {
  callNextPatient,
  cancelQueueEntry,
  completeConsultation,
  getActiveQueue,
  getQueueSummary,
  setDemoModeEnabled,
} from '../services/queueApi';

export default function StaffDashboard() {
  const [queue, setQueue] = useState([]);
  const [summary, setSummary] = useState({
    currentPatient: null,
    waitingCount: 0,
    completedCount: 0,
  });
  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState('');
  const [error, setError] = useState('');
  const [backendUnavailable, setBackendUnavailable] = useState(false);
  const [notice, setNotice] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    setBackendUnavailable(false);

    try {
      const [queueData, summaryData] = await Promise.all([
        getActiveQueue(),
        getQueueSummary().catch(() => null),
      ]);

      const list = queueData.queue || [];
      setQueue(list);

      const activeServing =
        summaryData?.currentPatient ||
        queueData.currentPatient ||
        list.find((p) => p.status === 'in_progress') ||
        list.find((p) => p.status === 'called') ||
        null;

      const waitingFromList = list.filter((p) => p.status === 'waiting').length;
      const completedFromList = list.filter((p) => p.status === 'completed').length;

      setSummary({
        currentPatient: activeServing,
        waitingCount: summaryData?.waitingCount ?? waitingFromList,
        completedCount: summaryData?.completedCount ?? completedFromList,
      });

      setLastUpdated(new Date());
    } catch (err) {
      setError(err.message || 'Unable to load staff dashboard data.');
      setBackendUnavailable(Boolean(err.isUnavailable || err.status === 404));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
    window.addEventListener('mediqueue:demo-mode-changed', loadDashboard);
    return () => {
      window.removeEventListener('mediqueue:demo-mode-changed', loadDashboard);
    };
  }, [loadDashboard]);

  async function handleCallNext() {
    setActionLoading('next');
    setError('');
    setNotice('');

    try {
      const called = await callNextPatient(departmentFilter);
      setNotice(
        called?.queueNumber
          ? `Called ${called.queueNumber}${called.name ? ` (${called.name})` : ''} to consultation.`
          : 'Next patient called.'
      );
      await loadDashboard();
    } catch (err) {
      setError(err.message || 'Unable to call next patient.');
      setBackendUnavailable(Boolean(err.isUnavailable));
    } finally {
      setActionLoading('');
    }
  }

  async function handleComplete(patientId) {
    if (!patientId) return;
    setActionLoading(`complete:${patientId}`);
    setError('');
    setNotice('');

    try {
      await completeConsultation(patientId);
      setNotice('Consultation marked as completed.');
      await loadDashboard();
    } catch (err) {
      setError(err.message || 'Unable to mark consultation as completed.');
      setBackendUnavailable(Boolean(err.isUnavailable));
    } finally {
      setActionLoading('');
    }
  }

  async function handleCancel(patientId) {
    if (!patientId) return;
    setActionLoading(`cancel:${patientId}`);
    setError('');
    setNotice('');

    try {
      await cancelQueueEntry(patientId);
      setNotice('Queue entry cancelled.');
      await loadDashboard();
    } catch (err) {
      setError(err.message || 'Unable to cancel queue entry.');
      setBackendUnavailable(Boolean(err.isUnavailable));
    } finally {
      setActionLoading('');
    }
  }

  const waitingQueue = useMemo(() => {
    return queue.filter((patient) => {
      const isWaiting = patient.status === 'waiting';
      const matchesDept =
        departmentFilter === 'ALL' || patient.department === departmentFilter;
      return isWaiting && matchesDept;
    });
  }, [queue, departmentFilter]);

  const activePatients = useMemo(() => {
    return queue.filter((patient) => {
      const isVisible = ['waiting', 'called', 'in_progress'].includes(patient.status);
      const matchesDept =
        departmentFilter === 'ALL' || patient.department === departmentFilter;
      return isVisible && matchesDept;
    });
  }, [queue, departmentFilter]);

  const currentPatient = summary.currentPatient;
  const isBusy = loading || Boolean(actionLoading);

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Staff Queue Dashboard</h1>
          <p className="page-subtitle">
            Monitor active queues, call the next patient, and complete consultations.
          </p>
        </div>

        <div className="dashboard-toolbar">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={loadDashboard}
            disabled={isBusy}
          >
            {loading ? <LoadingSpinner label="Refreshing..." /> : 'Refresh Queue'}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleCallNext}
            disabled={isBusy || waitingQueue.length === 0}
          >
            {actionLoading === 'next' ? (
              <LoadingSpinner label="Calling Next..." />
            ) : (
              'Call Next Patient'
            )}
          </button>
        </div>
      </div>

      {error && (
        <Alert
          variant="error"
          title="Queue Action Failed"
          action={
            <div className="row-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={loadDashboard}
                disabled={isBusy}
              >
                Retry
              </button>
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

      {notice && (
        <Alert variant="success" title="Queue Updated">
          {notice}
        </Alert>
      )}

      <div className="stats-grid">
        <StatCard
          label="Now Serving"
          value={currentPatient ? currentPatient.queueNumber || currentPatient.name : 'None'}
          hint={
            currentPatient
              ? `${currentPatient.name} • ${currentPatient.department}`
              : 'No active consultation'
          }
          accent="primary"
        />
        <StatCard
          label="Total Waiting"
          value={summary.waitingCount}
          hint="Patients in waiting queue"
          accent="warning"
        />
        <StatCard
          label="Total Completed"
          value={summary.completedCount}
          hint="Consultations finished today"
          accent="success"
        />
      </div>

      <section className="card card-elevated now-serving-card">
        <div className="now-serving-header">
          <div>
            <span className="ticket-eyebrow">Current Consultation</span>
            <h2 className="card-title">
              {currentPatient
                ? `${currentPatient.queueNumber} — ${currentPatient.name}`
                : 'No patient is currently being served'}
            </h2>
            {currentPatient ? (
              <p className="field-hint">
                {currentPatient.department} • {formatPatientType(currentPatient.type)} •
                Arrived {formatArrivalTime(currentPatient.arrivalTime)}
              </p>
            ) : (
              <p className="field-hint">
                Click &ldquo;Call Next Patient&rdquo; when you are ready for the next waiting patient.
              </p>
            )}
          </div>

          {currentPatient && (
            <div className="now-serving-actions">
              <StatusBadge status={currentPatient.status} />
              <button
                type="button"
                className="btn btn-success"
                onClick={() => handleComplete(currentPatient.id)}
                disabled={isBusy}
              >
                {actionLoading === `complete:${currentPatient.id}` ? (
                  <LoadingSpinner label="Completing..." />
                ) : (
                  'Mark as Completed'
                )}
              </button>
            </div>
          )}
        </div>
      </section>

      <section className="card">
        <div className="queue-list-header">
          <div>
            <h2 className="card-title">Active &amp; Waiting Queue</h2>
            <p className="field-hint">
              Showing {activePatients.length} active patient
              {activePatients.length === 1 ? '' : 's'}
              {lastUpdated
                ? ` • Updated ${lastUpdated.toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}`
                : ''}
            </p>
          </div>

          <div className="filter-group">
            <label htmlFor="dept-filter" className="field-hint">
              Department:
            </label>
            <select
              id="dept-filter"
              className="form-select filter-select"
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
            >
              <option value="ALL">All Departments</option>
              {DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading && queue.length === 0 ? (
          <div className="loading-card">
            <LoadingSpinner label="Loading hospital queue..." size="lg" />
          </div>
        ) : activePatients.length === 0 ? (
          <div className="empty-state">
            <p className="text-muted">
              No waiting or active patients
              {departmentFilter !== 'ALL' ? ` in ${departmentFilter}` : ''}.
            </p>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="queue-table">
              <thead>
                <tr>
                  <th>Queue #</th>
                  <th>Patient Name</th>
                  <th>Department</th>
                  <th>Est. Wait</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {activePatients.map((patient) => {
                  const isCalledOrActive = ['called', 'in_progress'].includes(
                    patient.status
                  );
                  const canCancel = ['waiting', 'called'].includes(patient.status);

                  return (
                    <tr key={patient.id || patient.queueNumber}>
                      <td>
                        <strong className="queue-num-cell">
                          {patient.queueNumber || '—'}
                        </strong>
                      </td>
                      <td>
                        <div className="patient-name-cell">
                          <strong>{patient.name}</strong>
                          <span className="field-hint">
                            {formatPatientType(patient.type)}
                          </span>
                        </div>
                      </td>
                      <td>{patient.department}</td>
                      <td>
                        {isCalledOrActive
                          ? 'Now serving'
                          : formatWaitTime(patient.estimatedWaitingTime)}
                      </td>
                      <td>
                        <StatusBadge status={patient.status} />
                      </td>
                      <td>
                        <div className="row-actions">
                          {isCalledOrActive && (
                            <button
                              type="button"
                              className="btn btn-success btn-sm"
                              onClick={() => handleComplete(patient.id)}
                              disabled={isBusy}
                            >
                              {actionLoading === `complete:${patient.id}` ? (
                                <LoadingSpinner label="Saving..." />
                              ) : (
                                'Mark as Completed'
                              )}
                            </button>
                          )}
                          {canCancel && (
                            <button
                              type="button"
                              className="btn btn-danger-outline btn-sm"
                              onClick={() => handleCancel(patient.id)}
                              disabled={isBusy}
                            >
                              {actionLoading === `cancel:${patient.id}` ? (
                                <LoadingSpinner label="Cancelling..." />
                              ) : (
                                'Cancel'
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
