const DEMO_STORAGE_KEY = 'mediqueue_demo_records';
const AVG_MINUTES_PER_PATIENT = 10;

function seedRecords() {
  const now = Date.now();
  return [
    {
      id: 'MQ-101',
      name: 'Nimali Fernando',
      department: 'General Medicine',
      type: 'appointment',
      queueNumber: 'Q-001',
      status: 'completed',
      arrivalTime: new Date(now - 35 * 60000).toISOString(),
    },
    {
      id: 'MQ-102',
      name: 'Kasun Jayawardena',
      department: 'General Medicine',
      type: 'walk-in',
      queueNumber: 'Q-002',
      status: 'in_progress',
      arrivalTime: new Date(now - 20 * 60000).toISOString(),
    },
    {
      id: 'MQ-103',
      name: 'Tharushi Silva',
      department: 'Cardiology',
      type: 'appointment',
      queueNumber: 'Q-003',
      status: 'waiting',
      arrivalTime: new Date(now - 10 * 60000).toISOString(),
    },
    {
      id: 'MQ-104',
      name: 'Ruwan Bandara',
      department: 'General Medicine',
      type: 'walk-in',
      queueNumber: 'Q-004',
      status: 'waiting',
      arrivalTime: new Date(now - 5 * 60000).toISOString(),
    },
  ];
}

function loadRecords() {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) {
      const seeded = seedRecords();
      saveRecords(seeded);
      return seeded;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : seedRecords();
  } catch {
    return seedRecords();
  }
}

function saveRecords(records) {
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(records));
}

function enrichRecords(records) {
  const waitingList = records.filter((r) => r.status === 'waiting');
  return records.map((record) => {
    if (record.status !== 'waiting') {
      return {
        ...record,
        patientsAhead: 0,
        estimatedWaitingTime: 0,
      };
    }
    const index = waitingList.findIndex((w) => w.id === record.id);
    const ahead = index >= 0 ? index : 0;
    return {
      ...record,
      patientsAhead: ahead,
      estimatedWaitingTime: (ahead + 1) * AVG_MINUTES_PER_PATIENT,
    };
  });
}

function findCurrentServing(records) {
  return (
    records.find((r) => r.status === 'in_progress') ||
    records.find((r) => r.status === 'called') ||
    null
  );
}

/**
 * Opt-in offline demo store used only when the user explicitly enables Demo Mode.
 */
export const demoStore = {
  register({ name, department, type }) {
    const records = loadRecords();
    const nextNum = records.length + 1;
    const queueNumber = `Q-${String(nextNum).padStart(3, '0')}`;
    const newRecord = {
      id: `MQ-${100 + nextNum}`,
      name,
      department,
      type,
      queueNumber,
      status: 'waiting',
      arrivalTime: new Date().toISOString(),
    };
    const updated = [...records, newRecord];
    saveRecords(updated);
    return enrichRecords(updated).find((r) => r.id === newRecord.id);
  },

  getQueue(department) {
    const enriched = enrichRecords(loadRecords());
    const filtered =
      department && department !== 'ALL'
        ? enriched.filter((r) => r.department === department)
        : enriched;

    return {
      queue: filtered,
      currentPatient: findCurrentServing(enriched),
    };
  },

  getPatientById(id) {
    const enriched = enrichRecords(loadRecords());
    const patient = enriched.find(
      (r) => r.id.toLowerCase() === id.toLowerCase() || r.queueNumber.toLowerCase() === id.toLowerCase()
    );
    if (!patient) {
      throw new Error(`No demo queue record found for "${id}".`);
    }
    return {
      patient,
      currentPatient: findCurrentServing(enriched),
    };
  },

  getSummary() {
    const enriched = enrichRecords(loadRecords());
    return {
      currentPatient: findCurrentServing(enriched),
      waitingCount: enriched.filter((r) => r.status === 'waiting').length,
      completedCount: enriched.filter((r) => r.status === 'completed').length,
    };
  },

  callNext(department) {
    const records = loadRecords();
    const updated = records.map((r) =>
      r.status === 'in_progress' || r.status === 'called'
        ? { ...r, status: 'completed' }
        : r
    );

    const nextIdx = updated.findIndex(
      (r) =>
        r.status === 'waiting' &&
        (!department || department === 'ALL' || r.department === department)
    );

    if (nextIdx === -1) {
      throw new Error('No waiting patients available to call.');
    }

    updated[nextIdx] = { ...updated[nextIdx], status: 'in_progress' };
    saveRecords(updated);
    return enrichRecords(updated)[nextIdx];
  },

  complete(id) {
    const records = loadRecords();
    const idx = records.findIndex((r) => r.id === id);
    if (idx === -1) {
      throw new Error('Patient record not found.');
    }
    records[idx] = { ...records[idx], status: 'completed' };
    saveRecords(records);
    return enrichRecords(records)[idx];
  },

  cancel(id) {
    const records = loadRecords();
    const idx = records.findIndex((r) => r.id === id);
    if (idx === -1) {
      throw new Error('Patient record not found.');
    }
    records[idx] = { ...records[idx], status: 'cancelled' };
    saveRecords(records);
    return enrichRecords(records)[idx];
  },
};
