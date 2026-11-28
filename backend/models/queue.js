import { randomUUID } from 'node:crypto';
import { recalculateQueueEstimates } from '../utils/waitingTime.js';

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
 * Return active queue entries (waiting, called, or in_progress), optionally filtered by department.
 * @param {string} [department]
 */
export function getActiveQueue(department) {
  const active = queueEntries.filter(isActivePatient);
  if (!department) {
    return active;
  }

  const normalized = department.trim().toLowerCase();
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
  const normalized = department ? department.trim().toLowerCase() : null;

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
 * Clear all queue entries and reset the ticket counter (used by automated tests).
 */
export function resetQueue() {
  queueEntries.length = 0;
  sequenceCounter = 0;
}
