import { Router } from 'express';
import { createPatient, PATIENT_TYPES } from '../models/queue.js';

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

export default router;
