import { randomUUID } from 'node:crypto';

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
 * Register a new patient at the end of the in-memory queue.
 * @param {{ name: string, department: string, type: string }} payload
 */
export function createPatient({ name, department, type }) {
  sequenceCounter += 1;
  const activeAhead = queueEntries.filter(isActivePatient).length;
  const avgMinutes = Number(process.env.AVG_CONSULTATION_MINUTES) || 10;

  const patient = {
    id: randomUUID(),
    name,
    department,
    type,
    queueNumber: formatQueueNumber(sequenceCounter),
    status: QUEUE_STATUSES.WAITING,
    arrivalTime: new Date().toISOString(),
    patientsAhead: activeAhead,
    estimatedWaitingTime: activeAhead * avgMinutes,
  };

  queueEntries.push(patient);
  return patient;
}

/**
 * Return all queue entries in arrival order.
 */
export function getAllPatients() {
  return queueEntries;
}

/**
 * Find a single patient entry by its unique ID.
 * @param {string} id
 */
export function findPatientById(id) {
  return queueEntries.find((entry) => entry.id === id) || null;
}

/**
 * Clear all queue entries and reset the ticket counter (used by automated tests).
 */
export function resetQueue() {
  queueEntries.length = 0;
  sequenceCounter = 0;
}
