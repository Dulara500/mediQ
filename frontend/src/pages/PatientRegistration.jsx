import { useState } from 'react';
import { Link } from 'react-router-dom';
import Alert from '../components/Alert';
import LoadingSpinner from '../components/LoadingSpinner';
import StatusBadge from '../components/StatusBadge';
import {
  DEPARTMENTS,
  PATIENT_TYPES,
  STORAGE_KEYS,
  formatArrivalTime,
  formatPatientType,
  formatWaitTime,
} from '../constants/queue';
import { registerPatient, setDemoModeEnabled } from '../services/queueApi';

const INITIAL_FORM = {
  name: '',
  department: DEPARTMENTS[0],
  type: 'walk-in',
};

export default function PatientRegistration() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [backendUnavailable, setBackendUnavailable] = useState(false);
  const [registeredPatient, setRegisteredPatient] = useState(null);
  const [copiedId, setCopiedId] = useState(false);

  function validate(values) {
    const errors = {};
    const trimmedName = values.name.trim();

    if (!trimmedName) {
      errors.name = 'Patient name is required.';
    } else if (trimmedName.length < 2) {
      errors.name = 'Please enter at least 2 characters.';
    }

    if (!values.department) {
      errors.department = 'Please select a department.';
    }

    if (!['walk-in', 'appointment'].includes(values.type)) {
      errors.type = 'Please select a valid visit type.';
    }

    return errors;
  }

  function handleChange(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: '' }));
    }
    if (submitError) {
      setSubmitError('');
      setBackendUnavailable(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const errors = validate(form);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    setSubmitError('');
    setBackendUnavailable(false);

    try {
      const patient = await registerPatient({
        name: form.name.trim(),
        department: form.department,
        type: form.type,
      });

      if (patient.id) {
        localStorage.setItem(STORAGE_KEYS.LAST_PATIENT_ID, String(patient.id));
      }

      setRegisteredPatient(patient);
      setCopiedId(false);
    } catch (err) {
      setSubmitError(
        err.message || 'Unable to register patient. Please try again.'
      );
      setBackendUnavailable(Boolean(err.isUnavailable || err.status === 404));
    } finally {
      setSubmitting(false);
    }
  }

  function handleReset() {
    setForm(INITIAL_FORM);
    setFieldErrors({});
    setSubmitError('');
    setBackendUnavailable(false);
    setRegisteredPatient(null);
    setCopiedId(false);
  }

  async function handleCopyId() {
    if (!registeredPatient?.id) return;
    try {
      await navigator.clipboard.writeText(String(registeredPatient.id));
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      setCopiedId(false);
    }
  }

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Patient Queue Registration</h1>
          <p className="page-subtitle">
            Check in for your hospital visit to receive a queue number and live wait estimate.
          </p>
        </div>
        <Link to="/status" className="btn btn-secondary">
          Already have a Queue ID?
        </Link>
      </div>

      {registeredPatient ? (
        <section className="card card-elevated ticket-card" aria-live="polite">
          <div className="ticket-header">
            <div>
              <span className="ticket-eyebrow">Registration Confirmed</span>
              <h2 className="ticket-title">
                Welcome, {registeredPatient.name}
              </h2>
            </div>
            <StatusBadge status={registeredPatient.status || 'waiting'} />
          </div>

          <div className="ticket-number-banner">
            <span className="ticket-number-label">Your Queue Number</span>
            <strong className="ticket-number-value">
              {registeredPatient.queueNumber || '—'}
            </strong>
          </div>

          <div className="ticket-grid">
            <div className="ticket-detail">
              <span className="ticket-detail-label">Patient ID</span>
              <div className="ticket-id-row">
                <code className="ticket-id-code">{registeredPatient.id || '—'}</code>
                {registeredPatient.id && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleCopyId}
                  >
                    {copiedId ? 'Copied' : 'Copy ID'}
                  </button>
                )}
              </div>
            </div>

            <div className="ticket-detail">
              <span className="ticket-detail-label">Estimated Waiting Time</span>
              <strong className="ticket-detail-value">
                {formatWaitTime(registeredPatient.estimatedWaitingTime)}
              </strong>
            </div>

            <div className="ticket-detail">
              <span className="ticket-detail-label">Patients Ahead</span>
              <strong className="ticket-detail-value">
                {registeredPatient.patientsAhead ?? 0}
              </strong>
            </div>

            <div className="ticket-detail">
              <span className="ticket-detail-label">Department</span>
              <strong className="ticket-detail-value">
                {registeredPatient.department}
              </strong>
            </div>

            <div className="ticket-detail">
              <span className="ticket-detail-label">Visit Type</span>
              <strong className="ticket-detail-value">
                {formatPatientType(registeredPatient.type)}
              </strong>
            </div>

            <div className="ticket-detail">
              <span className="ticket-detail-label">Arrival Time</span>
              <strong className="ticket-detail-value">
                {formatArrivalTime(registeredPatient.arrivalTime)}
              </strong>
            </div>
          </div>

          <Alert variant="info">
            Save your Patient ID to check your live position anytime. Estimated wait
            times are approximate and may change based on consultation duration.
          </Alert>

          <div className="ticket-actions">
            <Link
              to={
                registeredPatient.id
                  ? `/status/${encodeURIComponent(registeredPatient.id)}`
                  : '/status'
              }
              className="btn btn-primary btn-lg"
            >
              View Queue Status
            </Link>
            <button
              type="button"
              className="btn btn-secondary btn-lg"
              onClick={handleReset}
            >
              Register Another Patient
            </button>
          </div>
        </section>
      ) : (
        <div className="registration-grid">
          <section className="card card-elevated">
            <h2 className="card-title">New Queue Entry</h2>
            <p className="card-description">
              Enter patient details below to join the active hospital queue.
            </p>

            {submitError && (
              <div className="mb-4">
                <Alert
                  variant="error"
                  title="Registration Error"
                  action={
                    backendUnavailable ? (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          setDemoModeEnabled(true);
                          setSubmitError('');
                          setBackendUnavailable(false);
                        }}
                      >
                        Try Offline Demo
                      </button>
                    ) : null
                  }
                >
                  {submitError}
                </Alert>
              </div>
            )}

            <form className="form-stack" onSubmit={handleSubmit} noValidate>
              <div className="form-field">
                <label htmlFor="patient-name" className="form-label">
                  Patient Full Name
                </label>
                <input
                  id="patient-name"
                  name="name"
                  type="text"
                  className={`form-input${fieldErrors.name ? ' form-input-error' : ''}`}
                  placeholder="e.g., Amaya Perera"
                  value={form.name}
                  onChange={(e) => handleChange('name', e.target.value)}
                  disabled={submitting}
                  aria-invalid={Boolean(fieldErrors.name)}
                  aria-describedby={fieldErrors.name ? 'patient-name-error' : undefined}
                  autoComplete="name"
                />
                {fieldErrors.name && (
                  <span id="patient-name-error" className="field-error">
                    {fieldErrors.name}
                  </span>
                )}
              </div>

              <div className="form-field">
                <label htmlFor="patient-department" className="form-label">
                  Department
                </label>
                <select
                  id="patient-department"
                  name="department"
                  className={`form-select${fieldErrors.department ? ' form-select-error' : ''}`}
                  value={form.department}
                  onChange={(e) => handleChange('department', e.target.value)}
                  disabled={submitting}
                  aria-invalid={Boolean(fieldErrors.department)}
                >
                  {DEPARTMENTS.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
                {fieldErrors.department && (
                  <span className="field-error">{fieldErrors.department}</span>
                )}
              </div>

              <div className="form-field">
                <span className="form-label">Patient Type</span>
                <div className="radio-card-grid" role="radiogroup" aria-label="Patient Type">
                  {PATIENT_TYPES.map((option) => {
                    const selected = form.type === option.value;
                    return (
                      <label
                        key={option.value}
                        className={`radio-card${selected ? ' radio-card-selected' : ''}`}
                      >
                        <input
                          type="radio"
                          name="patientType"
                          value={option.value}
                          checked={selected}
                          onChange={(e) => handleChange('type', e.target.value)}
                          disabled={submitting}
                          className="sr-only"
                        />
                        <span className="radio-card-title">{option.label}</span>
                        <span className="radio-card-desc">{option.description}</span>
                      </label>
                    );
                  })}
                </div>
                {fieldErrors.type && (
                  <span className="field-error">{fieldErrors.type}</span>
                )}
              </div>

              <div className="form-actions">
                <button
                  type="submit"
                  className="btn btn-primary btn-lg btn-block"
                  disabled={submitting}
                >
                  {submitting ? (
                    <LoadingSpinner label="Registering Patient..." />
                  ) : (
                    'Register for Queue'
                  )}
                </button>
              </div>
            </form>
          </section>

          <aside className="card info-sidebar">
            <h2 className="card-title">How MediQueue Works</h2>
            <ol className="steps-list">
              <li>
                <strong>Check in online or at reception</strong>
                <span>Select your department and whether you are a walk-in or appointment patient.</span>
              </li>
              <li>
                <strong>Get your Queue Number</strong>
                <span>Receive your unique queue ticket, Patient ID, and estimated wait time immediately.</span>
              </li>
              <li>
                <strong>Track live progress</strong>
                <span>Monitor how many patients are ahead of you and watch for when your number is called.</span>
              </li>
            </ol>
          </aside>
        </div>
      )}
    </div>
  );
}
