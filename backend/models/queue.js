import { randomUUID } from 'node:crypto';
import {
  ESTIMATION_DISCLAIMER,
  getAverageConsultationMinutes,
  recalculateQueueEstimates,
} from '../utils/waitingTime.js';

export const QUEUE_STATUSES = Object.freeze({
  WAITING: 'waiting',
  CALLED: 'called',
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
});

export const PATIENT_TYPES = Object.freeze(['appointment', 'walk-in']);
export const INACTIVE_STATUSES = new Set([
  QUEUE_STATUSES.COMPLETED,
  QUEUE_STATUSES.CANCELLED,
]);

// In-memory store for the hackathon MVP (resets when server restarts)
const queueEntries = [];
let sequenceCounter = 0;

/**
 * Format a numeric sequence as a zero-padded queue ticket (e.g. Q-001).
 * @param {number} sequence
 * @returns {string}
 */
export function formatQueueNumber(sequence) {
  return `Q-${String(sequence).padStart(3, '0')}`;
}

/**
 * Return true if the patient is still active in the queue (not completed or cancelled).
 * @param {{ status: string }} patient
 * @returns {boolean}
 */
export function isActivePatient(patient) {
  return !INACTIVE_STATUSES.has(patient.status);
}

/**
 * Recalculate `patientsAhead` and `estimatedWaitingTime` for all entries in the queue.
 */
export function recalculateAll() {
  return recalculateQueueEstimates(queueEntries, {
    waitingStatus: QUEUE_STATUSES.WAITING,
    inactiveStatuses: INACTIVE_STATUSES,
  });
}

/**
 * Register a new patient at the end of the in-memory queue.
 * @param {{ name: string, department: string, type: string }} payload
 */
export function createPatient({ name, department, type }) {
  sequenceCounter += 1;

  const patient = {
    id: randomUUID(),
    name,
    department,
    type,
    queueNumber: formatQueueNumber(sequenceCounter),
    status: QUEUE_STATUSES.WAITING,
    arrivalTime: new Date().toISOString(),
    patientsAhead: 0,
    estimatedWaitingTime: 0,
  };

  queueEntries.push(patient);
  recalculateAll();
  return patient;
}

/**
 * Return all queue entries in arrival order.
 */
export function getAllPatients() {
  return queueEntries;
}

/**
 * Normalize an optional department filter string; returns null when empty/whitespace.
 * @param {string} [department]
 * @returns {string | null}
 */
function normalizeDepartmentFilter(department) {
  if (typeof department !== 'string') {
    return null;
  }
  const trimmed = department.trim().toLowerCase();
  return trimmed || null;
}

/**
 * Return active queue entries (waiting, called, or in_progress), optionally filtered by department.
 * @param {string} [department]
 */
export function getActiveQueue(department) {
  const active = queueEntries.filter(isActivePatient);
  const normalized = normalizeDepartmentFilter(department);
  if (!normalized) {
    return active;
  }

  return active.filter((entry) => entry.department.toLowerCase() === normalized);
}

/**
 * Find a single patient entry by its unique ID.
 * @param {string} id
 */
export function findPatientById(id) {
  return queueEntries.find((entry) => entry.id === id) || null;
}

/**
 * Call the next waiting patient (FIFO), optionally within a specific department.
 * Updates status to 'in_progress' and returns the updated patient, or null if none waiting.
 * @param {string} [department]
 */
export function callNextWaitingPatient(department) {
  const normalized = normalizeDepartmentFilter(department);

  const nextPatient = queueEntries.find((entry) => {
    if (entry.status !== QUEUE_STATUSES.WAITING) {
      return false;
    }
    if (normalized && entry.department.toLowerCase() !== normalized) {
      return false;
    }
    return true;
  });

  if (!nextPatient) {
    return null;
  }

  nextPatient.status = QUEUE_STATUSES.IN_PROGRESS;
  nextPatient.calledAt = new Date().toISOString();
  recalculateAll();

  return nextPatient;
}

/**
 * Transition an active patient to an inactive terminal status ('completed' or 'cancelled')
 * and recalculate waiting times for all remaining active patients.
 * @param {string} id
 * @param {'completed' | 'cancelled'} targetStatus
 * @param {'completedAt' | 'cancelledAt'} timestampField
 */
function transitionToTerminalStatus(id, targetStatus, timestampField) {
  const patient = findPatientById(id);
  if (!patient) {
    return { error: `Patient with id '${id}' not found`, statusCode: 404 };
  }

  if (INACTIVE_STATUSES.has(patient.status)) {
    return {
      error: `Cannot mark patient ${patient.queueNumber} as '${targetStatus}' because current status is '${patient.status}'`,
      statusCode: 400,
    };
  }

  patient.status = targetStatus;
  patient[timestampField] = new Date().toISOString();
  recalculateAll();

  return { patient };
}

/**
 * Mark a patient as completed and recalculate queue estimates.
 * @param {string} id
 */
export function completePatient(id) {
  return transitionToTerminalStatus(id, QUEUE_STATUSES.COMPLETED, 'completedAt');
}

/**
 * Cancel a patient queue entry and recalculate queue estimates.
 * @param {string} id
 */
export function cancelPatient(id) {
  return transitionToTerminalStatus(id, QUEUE_STATUSES.CANCELLED, 'cancelledAt');
}

/**
 * Build queue status overview: current patient being served, waiting patients, and summary metrics.
 * @param {string} [department]
 */
export function getQueueStatus(department) {
  const normalized = normalizeDepartmentFilter(department);
  const scoped = normalized
    ? queueEntries.filter((entry) => entry.department.toLowerCase() === normalized)
    : queueEntries;

  const inProgressPatients = scoped.filter((e) => e.status === QUEUE_STATUSES.IN_PROGRESS);
  const calledPatients = scoped.filter((e) => e.status === QUEUE_STATUSES.CALLED);
  const waitingPatients = scoped.filter((e) => e.status === QUEUE_STATUSES.WAITING);
  const completedCount = scoped.filter((e) => e.status === QUEUE_STATUSES.COMPLETED).length;
  const cancelledCount = scoped.filter((e) => e.status === QUEUE_STATUSES.CANCELLED).length;

  const currentPatient =
    inProgressPatients[inProgressPatients.length - 1] ||
    calledPatients[calledPatients.length - 1] ||
    null;

  const averageConsultationMinutes = getAverageConsultationMinutes();
  const lastWaiting = waitingPatients[waitingPatients.length - 1];

  return {
    currentPatient,
    waitingPatients,
    summary: {
      totalRegistered: scoped.length,
      activeCount: inProgressPatients.length + calledPatients.length + waitingPatients.length,
      waitingCount: waitingPatients.length,
      calledCount: calledPatients.length,
      inProgressCount: inProgressPatients.length,
      completedCount,
      cancelledCount,
      averageConsultationMinutes,
      estimatedMaxWaitMinutes: lastWaiting ? lastWaiting.estimatedWaitingTime : 0,
      isApproximate: true,
      note: ESTIMATION_DISCLAIMER,
    },
  };
}

/**
 * Clear all queue entries and reset the ticket counter (used by automated tests).
 */
export function resetQueue() {
  queueEntries.length = 0;
  sequenceCounter = 0;
}
