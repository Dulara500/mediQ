import { Router } from 'express';
import {
  callNextWaitingPatient,
  cancelPatient,
  completePatient,
  createPatient,
  findPatientById,
  getActiveQueue,
  getQueueStatus,
  PATIENT_TYPES,
} from '../models/queue.js';
import {
  ESTIMATION_DISCLAIMER,
  getAverageConsultationMinutes,
} from '../utils/waitingTime.js';

const router = Router();

/**
 * Validate and normalize patient registration payload.
 */
function validateRegistrationPayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Request body must be a JSON object' };
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const department = typeof body.department === 'string' ? body.department.trim() : '';

  if (!name) {
    return { error: 'Patient name is required and must be a non-empty string' };
  }

  if (!department) {
    return { error: 'Department is required and must be a non-empty string' };
  }

  const rawType = body.type === undefined ? 'walk-in' : body.type;
  if (typeof rawType !== 'string') {
    return { error: `Patient type must be one of: ${PATIENT_TYPES.join(', ')}` };
  }

  const normalizedType = rawType.trim().toLowerCase();
  if (!PATIENT_TYPES.includes(normalizedType)) {
    return { error: `Invalid patient type '${rawType}'. Must be one of: ${PATIENT_TYPES.join(', ')}` };
  }

  return {
    value: {
      name,
      department,
      type: normalizedType,
    },
  };
}

// POST /api/queue — Register a new patient
router.post('/', (req, res) => {
  const { error, value } = validateRegistrationPayload(req.body);
  if (error) {
    return res.status(400).json({ ok: false, error });
  }

  const patient = createPatient(value);
  return res.status(201).json({
    ok: true,
    message: 'Patient registered to queue',
    data: patient,
  });
});

// GET /api/queue — Return the active queue (supports optional ?department=)
router.get('/', (req, res) => {
  const department = typeof req.query.department === 'string' ? req.query.department : undefined;
  const activeQueue = getActiveQueue(department);

  return res.json({
    ok: true,
    count: activeQueue.length,
    data: activeQueue,
    meta: {
      averageConsultationMinutes: getAverageConsultationMinutes(),
      isApproximate: true,
      note: ESTIMATION_DISCLAIMER,
    },
  });
});

// GET /api/queue/status — Return current patient being served, waiting patients, and queue summary
router.get('/status', (req, res) => {
  const department = typeof req.query.department === 'string' ? req.query.department : undefined;
  const status = getQueueStatus(department);

  return res.json({
    ok: true,
    data: status,
  });
});

// PATCH /api/queue/next — Call the next eligible waiting patient
router.patch('/next', (req, res) => {
  const department =
    typeof req.query.department === 'string'
      ? req.query.department
      : typeof req.body?.department === 'string'
        ? req.body.department
        : undefined;

  const nextPatient = callNextWaitingPatient(department);
  if (!nextPatient) {
    return res.status(404).json({
      ok: false,
      error: department
        ? `No waiting patients in queue for department '${department}'`
        : 'No waiting patients in queue',
      data: null,
    });
  }

  return res.json({
    ok: true,
    message: `Called patient ${nextPatient.queueNumber}`,
    data: nextPatient,
  });
});

// PATCH /api/queue/:id/complete — Mark a patient as completed
router.patch('/:id/complete', (req, res) => {
  const result = completePatient(req.params.id);
  if (result.error) {
    return res.status(result.statusCode).json({ ok: false, error: result.error });
  }

  return res.json({
    ok: true,
    message: `Patient ${result.patient.queueNumber} marked as completed`,
    data: result.patient,
  });
});

// PATCH /api/queue/:id/cancel — Cancel a queue entry
router.patch('/:id/cancel', (req, res) => {
  const result = cancelPatient(req.params.id);
  if (result.error) {
    return res.status(result.statusCode).json({ ok: false, error: result.error });
  }

  return res.json({
    ok: true,
    message: `Patient ${result.patient.queueNumber} cancelled`,
    data: result.patient,
  });
});

// GET /api/queue/:id — Return a particular patient's queue information
router.get('/:id', (req, res) => {
  const patient = findPatientById(req.params.id);
  if (!patient) {
    return res.status(404).json({
      ok: false,
      error: `Patient with id '${req.params.id}' not found`,
    });
  }

  return res.json({
    ok: true,
    data: patient,
  });
});

export default router;
