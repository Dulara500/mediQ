import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { resetQueue } from '../models/queue.js';
import app from '../server.js';

let server;
let baseUrl;

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  });
  const body = await response.json();
  return { status: response.status, body };
}

before(async () => {
  process.env.AVG_CONSULTATION_MINUTES = '10';
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const { port } = server.address();
      baseUrl = `http://localhost:${port}`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

beforeEach(() => {
  resetQueue();
  process.env.AVG_CONSULTATION_MINUTES = '10';
});

describe('MediQueue Backend API', () => {
  it('responds to health check endpoints', async () => {
    const root = await request('/');
    assert.equal(root.status, 200);
    assert.equal(root.body.ok, true);

    const health = await request('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.body.ok, true);
  });

  it('handles an empty queue cleanly', async () => {
    const list = await request('/api/queue');
    assert.equal(list.status, 200);
    assert.equal(list.body.count, 0);
    assert.deepEqual(list.body.data, []);

    const status = await request('/api/queue/status');
    assert.equal(status.status, 200);
    assert.equal(status.body.data.currentPatient, null);
    assert.deepEqual(status.body.data.waitingPatients, []);
    assert.equal(status.body.data.summary.activeCount, 0);

    const next = await request('/api/queue/next', { method: 'PATCH' });
    assert.equal(next.status, 404);
    assert.equal(next.body.ok, false);
  });

  it('registers several patients with sequential queue numbers and accurate waiting estimates', async () => {
    const p1 = await request('/api/queue', {
      method: 'POST',
      body: JSON.stringify({ name: 'Alice Perera', department: 'Cardiology', type: 'appointment' }),
    });
    assert.equal(p1.status, 201);
    assert.equal(p1.body.data.queueNumber, 'Q-001');
    assert.equal(p1.body.data.status, 'waiting');
    assert.equal(p1.body.data.type, 'appointment');
    assert.equal(p1.body.data.patientsAhead, 0);
    assert.equal(p1.body.data.estimatedWaitingTime, 0);

    const p2 = await request('/api/queue', {
      method: 'POST',
      body: JSON.stringify({ name: 'Bob Silva', department: 'General' }),
    });
    assert.equal(p2.status, 201);
    assert.equal(p2.body.data.queueNumber, 'Q-002');
    assert.equal(p2.body.data.type, 'walk-in');
    assert.equal(p2.body.data.patientsAhead, 1);
    assert.equal(p2.body.data.estimatedWaitingTime, 10);

    const p3 = await request('/api/queue', {
      method: 'POST',
      body: JSON.stringify({ name: 'Carol Fernando', department: 'General', type: 'Walk-In' }),
    });
    assert.equal(p3.status, 201);
    assert.equal(p3.body.data.queueNumber, 'Q-003');
    assert.equal(p3.body.data.type, 'walk-in');
    assert.equal(p3.body.data.patientsAhead, 2);
    assert.equal(p3.body.data.estimatedWaitingTime, 20);
  });

  it('calls next patient, recalculates on cancel and complete, and preserves monotonic queue numbers', async () => {
    const p1 = (await request('/api/queue', {
      method: 'POST',
      body: JSON.stringify({ name: 'Patient 1', department: 'General' }),
    })).body.data;
    const p2 = (await request('/api/queue', {
      method: 'POST',
      body: JSON.stringify({ name: 'Patient 2', department: 'General' }),
    })).body.data;
    const p3 = (await request('/api/queue', {
      method: 'POST',
      body: JSON.stringify({ name: 'Patient 3', department: 'General' }),
    })).body.data;

    // Call next -> Patient 1 becomes in_progress
    const called = await request('/api/queue/next', { method: 'PATCH' });
    assert.equal(called.status, 200);
    assert.equal(called.body.data.id, p1.id);
    assert.equal(called.body.data.status, 'in_progress');
    assert.equal(called.body.data.patientsAhead, 0);
    assert.equal(called.body.data.estimatedWaitingTime, 0);

    // Status reflects currentPatient and 2 waiting patients
    const statusMid = await request('/api/queue/status');
    assert.equal(statusMid.status, 200);
    assert.equal(statusMid.body.data.currentPatient.id, p1.id);
    assert.equal(statusMid.body.data.waitingPatients.length, 2);
    assert.equal(statusMid.body.data.summary.inProgressCount, 1);

    // Cancel Patient 2 -> Patient 3 moves up to 1 patient ahead (10 min)
    const cancelled = await request(`/api/queue/${p2.id}/cancel`, { method: 'PATCH' });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.data.status, 'cancelled');

    const p3AfterCancel = await request(`/api/queue/${p3.id}`);
    assert.equal(p3AfterCancel.status, 200);
    assert.equal(p3AfterCancel.body.data.patientsAhead, 1);
    assert.equal(p3AfterCancel.body.data.estimatedWaitingTime, 10);

    // Complete Patient 1 -> Patient 3 moves up to 0 patients ahead (0 min)
    const completed = await request(`/api/queue/${p1.id}/complete`, { method: 'PATCH' });
    assert.equal(completed.status, 200);
    assert.equal(completed.body.data.status, 'completed');

    const p3AfterComplete = await request(`/api/queue/${p3.id}`);
    assert.equal(p3AfterComplete.body.data.patientsAhead, 0);
    assert.equal(p3AfterComplete.body.data.estimatedWaitingTime, 0);

    // Active queue now contains only Patient 3
    const active = await request('/api/queue');
    assert.equal(active.body.count, 1);
    assert.equal(active.body.data[0].id, p3.id);

    // Registering a new patient continues sequence at Q-004
    const p4 = await request('/api/queue', {
      method: 'POST',
      body: JSON.stringify({ name: 'Patient 4', department: 'General' }),
    });
    assert.equal(p4.body.data.queueNumber, 'Q-004');
    assert.equal(p4.body.data.patientsAhead, 1);
    assert.equal(p4.body.data.estimatedWaitingTime, 10);
  });

  it('supports configurable consultation duration and whitespace department filter fallback', async () => {
    process.env.AVG_CONSULTATION_MINUTES = '15';

    await request('/api/queue', {
      method: 'POST',
      body: JSON.stringify({ name: 'P1', department: 'Pediatrics' }),
    });
    const p2 = await request('/api/queue', {
      method: 'POST',
      body: JSON.stringify({ name: 'P2', department: 'Cardiology' }),
    });

    assert.equal(p2.body.data.estimatedWaitingTime, 15);

    const blankFilter = await request('/api/queue?department=%20%20%20');
    assert.equal(blankFilter.status, 200);
    assert.equal(blankFilter.body.count, 2);

    const cardioFilter = await request('/api/queue?department=cardiology');
    assert.equal(cardioFilter.status, 200);
    assert.equal(cardioFilter.body.count, 1);
    assert.equal(cardioFilter.body.data[0].name, 'P2');
  });

  it('validates invalid inputs and terminal state transitions', async () => {
    const missingName = await request('/api/queue', {
      method: 'POST',
      body: JSON.stringify({ name: '   ', department: 'General' }),
    });
    assert.equal(missingName.status, 400);
    assert.equal(missingName.body.ok, false);

    const missingDept = await request('/api/queue', {
      method: 'POST',
      body: JSON.stringify({ name: 'John', department: '' }),
    });
    assert.equal(missingDept.status, 400);

    const invalidType = await request('/api/queue', {
      method: 'POST',
      body: JSON.stringify({ name: 'John', department: 'General', type: 'vip' }),
    });
    assert.equal(invalidType.status, 400);

    const badJson = await fetch(`${baseUrl}/api/queue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json',
    });
    assert.equal(badJson.status, 400);

    const missingId = await request('/api/queue/non-existent-id');
    assert.equal(missingId.status, 404);

    const completeMissing = await request('/api/queue/non-existent-id/complete', {
      method: 'PATCH',
    });
    assert.equal(completeMissing.status, 404);

    const created = (await request('/api/queue', {
      method: 'POST',
      body: JSON.stringify({ name: 'John', department: 'General' }),
    })).body.data;

    const firstCancel = await request(`/api/queue/${created.id}/cancel`, { method: 'PATCH' });
    assert.equal(firstCancel.status, 200);

    const doubleComplete = await request(`/api/queue/${created.id}/complete`, { method: 'PATCH' });
    assert.equal(doubleComplete.status, 400);
  });
});
