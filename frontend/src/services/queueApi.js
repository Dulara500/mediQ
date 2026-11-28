import { STORAGE_KEYS } from '../constants/queue.js';
import { demoStore } from './demoQueueStore.js';

const REQUEST_TIMEOUT_MS = 8000;

/**
 * Resolve the API root URL without duplicating the `/api` prefix.
 */
function resolveApiBase() {
  const configured = (import.meta.env?.VITE_API_BASE_URL || '').trim();
  if (configured) {
    return configured.replace(/\/+$/, '').replace(/\/api$/, '');
  }
  return import.meta.env?.DEV ? '' : 'http://localhost:5000';
}

const API_ROOT = resolveApiBase();

export class ApiError extends Error {
  constructor(message, { status = 0, isUnavailable = false, isTimeout = false } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.isUnavailable = isUnavailable;
    this.isTimeout = isTimeout;
  }
}

export function isDemoModeEnabled() {
  return localStorage.getItem(STORAGE_KEYS.DEMO_MODE) === 'true';
}

export function setDemoModeEnabled(enabled) {
  if (enabled) {
    localStorage.setItem(STORAGE_KEYS.DEMO_MODE, 'true');
  } else {
    localStorage.removeItem(STORAGE_KEYS.DEMO_MODE);
  }
  window.dispatchEvent(new Event('mediqueue:demo-mode-changed'));
}

export function normalizePatient(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = raw.id ?? raw._id ?? null;
  return {
    id: id !== null ? String(id) : null,
    name: raw.name || 'Unnamed Patient',
    department: raw.department || 'General Medicine',
    type: raw.type || 'walk-in',
    queueNumber: raw.queueNumber || '—',
    status: raw.status || 'waiting',
    arrivalTime: raw.arrivalTime || raw.createdAt || null,
    estimatedWaitingTime: raw.estimatedWaitingTime ?? null,
    patientsAhead: raw.patientsAhead ?? 0,
  };
}

/**
 * Execute an HTTP JSON request against the MediQueue backend API.
 */
async function request(path, options = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${API_ROOT}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    });

    const contentType = response.headers.get('content-type') || '';
    const payload = contentType.includes('application/json')
      ? await response.json().catch(() => null)
      : null;

    if (!response.ok) {
      const serverMessage = payload?.error || payload?.message || '';

      if (
        [502, 503, 504].includes(response.status) ||
        (response.status === 500 && !payload)
      ) {
        throw new ApiError(
          'The MediQueue backend server is currently unreachable. Make sure the backend is running on http://localhost:5000.',
          { status: response.status, isUnavailable: true }
        );
      }

      if (response.status === 404 && serverMessage.startsWith('Route not found:')) {
        throw new ApiError(
          'The backend queue endpoints (/api/queue) are not available yet on the running server.',
          { status: 404, isUnavailable: true }
        );
      }

      throw new ApiError(
        serverMessage || `Request failed with status ${response.status}.`,
        { status: response.status }
      );
    }

    return payload;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }

    if (err?.name === 'AbortError') {
      throw new ApiError(
        'The backend server took too long to respond. Please check your connection and try again.',
        { isUnavailable: true, isTimeout: true }
      );
    }

    throw new ApiError(
      'Unable to connect to the MediQueue backend server (http://localhost:5000). Please check that the server is running.',
      { isUnavailable: true }
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function checkBackendHealth() {
  if (isDemoModeEnabled()) {
    return { ok: true, mode: 'demo' };
  }
  return request('/api/health');
}

export async function registerPatient({ name, department, type }) {
  if (isDemoModeEnabled()) {
    return demoStore.register({ name, department, type });
  }

  const payload = await request('/api/queue', {
    method: 'POST',
    body: JSON.stringify({ name, department, type }),
  });

  const patient = normalizePatient(payload?.patient || payload?.data || payload);
  if (!patient || (!patient.id && !patient.queueNumber)) {
    throw new ApiError('Unexpected registration response from backend.');
  }
  return patient;
}

export async function getActiveQueue(department) {
  if (isDemoModeEnabled()) {
    return demoStore.getQueue(department);
  }

  const query =
    department && department !== 'ALL'
      ? `?department=${encodeURIComponent(department)}`
      : '';

  const payload = await request(`/api/queue${query}`);
  const rawList = Array.isArray(payload)
    ? payload
    : payload?.queue || payload?.patients || payload?.data || [];

  return {
    queue: rawList.map(normalizePatient).filter(Boolean),
    currentPatient: normalizePatient(
      payload?.currentPatient || payload?.currentlyServing
    ),
  };
}

export async function getPatientQueueStatus(id) {
  const cleanId = String(id || '').trim();
  if (!cleanId) {
    throw new ApiError('Patient ID is required.', { status: 400 });
  }

  if (isDemoModeEnabled()) {
    return demoStore.getPatientById(cleanId);
  }

  const payload = await request(`/api/queue/${encodeURIComponent(cleanId)}`);
  const patient = normalizePatient(payload?.patient || payload?.data || payload);

  if (!patient || (!patient.id && !patient.queueNumber)) {
    throw new ApiError('Patient queue record was not found.', { status: 404 });
  }

  let currentPatient = normalizePatient(
    payload?.currentPatient || payload?.currentlyServing
  );

  if (!currentPatient) {
    try {
      const summary = await getQueueSummary();
      currentPatient = summary.currentPatient;
    } catch {
      // Supplementary summary lookup should not fail the primary status view.
    }
  }

  return { patient, currentPatient };
}

export async function getQueueSummary() {
  if (isDemoModeEnabled()) {
    return demoStore.getSummary();
  }

  const payload = await request('/api/queue/status');
  const data = payload?.data || payload || {};

  return {
    currentPatient: normalizePatient(data.currentPatient || data.currentlyServing),
    waitingCount:
      data.waitingCount ?? data.totalWaiting ?? data.waiting ?? 0,
    completedCount:
      data.completedCount ?? data.totalCompleted ?? data.completed ?? 0,
  };
}

export async function callNextPatient(department) {
  if (isDemoModeEnabled()) {
    return demoStore.callNext(department);
  }

  const body =
    department && department !== 'ALL' ? { department } : {};

  const payload = await request('/api/queue/next', {
    method: 'PATCH',
    body: JSON.stringify(body),
  });

  return normalizePatient(
    payload?.patient || payload?.currentPatient || payload?.data || payload
  );
}

export async function completeConsultation(id) {
  const cleanId = String(id || '').trim();
  if (!cleanId) {
    throw new ApiError('Patient ID is required.', { status: 400 });
  }

  if (isDemoModeEnabled()) {
    return demoStore.complete(cleanId);
  }

  const payload = await request(`/api/queue/${encodeURIComponent(cleanId)}/complete`, {
    method: 'PATCH',
  });

  return normalizePatient(payload?.patient || payload?.data || payload);
}

export async function cancelQueueEntry(id) {
  const cleanId = String(id || '').trim();
  if (!cleanId) {
    throw new ApiError('Patient ID is required.', { status: 400 });
  }

  if (isDemoModeEnabled()) {
    return demoStore.cancel(cleanId);
  }

  const payload = await request(`/api/queue/${encodeURIComponent(cleanId)}/cancel`, {
    method: 'PATCH',
  });

  return normalizePatient(payload?.patient || payload?.data || payload);
}
