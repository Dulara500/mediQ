export const DEPARTMENTS = [
  'General Medicine',
  'Cardiology',
  'Orthopedics',
  'Pediatrics',
  'Dermatology',
  'Emergency',
];

export const PATIENT_TYPES = [
  {
    value: 'walk-in',
    label: 'Walk-in',
    description: 'Same-day visit without prior booking',
  },
  {
    value: 'appointment',
    label: 'Appointment',
    description: 'Check-in for a scheduled time slot',
  },
];

export const STORAGE_KEYS = {
  LAST_PATIENT_ID: 'mediqueue_last_patient_id',
  DEMO_MODE: 'mediqueue_demo_mode',
};

/**
 * Format estimated waiting minutes into a concise, readable string.
 * @param {number|string|null|undefined} minutes
 */
export function formatWaitTime(minutes) {
  if (minutes === null || minutes === undefined || minutes === '') {
    return 'Calculating...';
  }
  const num = Number(minutes);
  if (Number.isNaN(num)) return String(minutes);
  if (num <= 0) return 'Next in line (~0 min)';
  if (num < 60) return `~${Math.round(num)} min`;
  const hrs = Math.floor(num / 60);
  const mins = Math.round(num % 60);
  return mins > 0 ? `~${hrs}h ${mins}m` : `~${hrs}h`;
}

/**
 * Format an ISO timestamp or date value into a local time string.
 * @param {string|number|Date|null|undefined} value
 */
export function formatArrivalTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/**
 * Format patient visit type for display.
 * @param {string|null|undefined} type
 */
export function formatPatientType(type) {
  if (!type) return 'Walk-in';
  return type === 'appointment' ? 'Appointment' : 'Walk-in';
}
