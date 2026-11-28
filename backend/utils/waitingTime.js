/**
 * Waiting-time estimation utilities for MediQueue MVP.
 *
 * NOTE: Waiting-time estimates are approximate and intentionally deterministic
 * (patientsAhead * averageConsultationMinutes). No AI or ML is used in the MVP.
 */

const DEFAULT_CONSULTATION_MINUTES = 10;

export const ESTIMATION_DISCLAIMER =
  'Estimated waiting times are approximate and based on a fixed average consultation duration.';

/**
 * Resolve the configurable average consultation duration in minutes.
 * Falls back to 10 minutes if AVG_CONSULTATION_MINUTES is unset or invalid.
 * @returns {number}
 */
export function getAverageConsultationMinutes() {
  const configured = Number(process.env.AVG_CONSULTATION_MINUTES);
  if (Number.isFinite(configured) && configured > 0) {
    return configured;
  }
  return DEFAULT_CONSULTATION_MINUTES;
}

/**
 * Calculate approximate waiting time in minutes for a given number of eligible patients ahead.
 * @param {number} patientsAhead
 * @param {number} [averageMinutes]
 * @returns {number}
 */
export function calculateEstimatedWaitingTime(
  patientsAhead,
  averageMinutes = getAverageConsultationMinutes()
) {
  const safeAhead = Math.max(0, Number(patientsAhead) || 0);
  return Math.round(safeAhead * averageMinutes);
}

/**
 * Recalculate `patientsAhead` and `estimatedWaitingTime` across all queue entries in-place.
 * Completed and cancelled entries are excluded from active queue counts.
 *
 * @param {Array<object>} queueEntries
 * @param {{ waitingStatus: string, inactiveStatuses: Set<string> }} options
 * @param {number} [averageMinutes]
 * @returns {Array<object>}
 */
export function recalculateQueueEstimates(
  queueEntries,
  { waitingStatus, inactiveStatuses },
  averageMinutes = getAverageConsultationMinutes()
) {
  let activeAhead = 0;

  for (const entry of queueEntries) {
    if (inactiveStatuses.has(entry.status)) {
      entry.patientsAhead = 0;
      entry.estimatedWaitingTime = 0;
      continue;
    }

    if (entry.status === waitingStatus) {
      entry.patientsAhead = activeAhead;
      entry.estimatedWaitingTime = calculateEstimatedWaitingTime(activeAhead, averageMinutes);
    } else {
      // Currently called or in_progress: 0 wait for this patient, still occupies a slot ahead of waiting patients
      entry.patientsAhead = 0;
      entry.estimatedWaitingTime = 0;
    }

    activeAhead += 1;
  }

  return queueEntries;
}
