# MediQueue Backend API Contract

## Base URL

- Local Development: `http://localhost:5000`
- Queue API Prefix: `http://localhost:5000/api/queue`
- Frontend Vite Proxy: `/api` -> `http://localhost:5000`

## Queue Data Model

### Patient Entry Object

```json
{
  "id": "b1f2c3d4-...",
  "name": "Alice Perera",
  "department": "Cardiology",
  "type": "appointment",
  "queueNumber": "Q-001",
  "status": "waiting",
  "arrivalTime": "2026-11-28T06:30:00.000Z",
  "patientsAhead": 0,
  "estimatedWaitingTime": 0
}
```

### Queue Number Format

- `Q-001`, `Q-002`, `Q-003`, ... (monotonically incrementing, zero-padded to 3 digits).

### Patient Types

- `appointment`
- `walk-in` (default if omitted)

### Status Values

- `waiting`
- `called`
- `in_progress`
- `completed`
- `cancelled`

## Waiting-Time Estimation Note

- `estimatedWaitingTime` is returned in **minutes** (`patientsAhead * AVG_CONSULTATION_MINUTES`, default `10` minutes per patient).
- Estimates are **approximate** and exclude `completed` and `cancelled` entries.

## Endpoints

### 1. Health Check
- `GET /` and `GET /api/health`
- Response `200`:
```json
{
  "ok": true,
  "service": "mediq-backend",
  "timestamp": "2026-11-28T06:30:00.000Z"
}
```

### 2. Register Patient
- `POST /api/queue`
- Request Body:
```json
{
  "name": "Alice Perera",
  "department": "Cardiology",
  "type": "appointment"
}
```
- Response `201`:
```json
{
  "ok": true,
  "message": "Patient registered to queue",
  "data": { "...patient" }
}
```

### 3. Get Active Queue
- `GET /api/queue` (optional query: `?department=Cardiology`)
- Response `200`:
```json
{
  "ok": true,
  "count": 2,
  "data": [ "...active patients" ],
  "meta": {
    "averageConsultationMinutes": 10,
    "isApproximate": true,
    "note": "Estimated waiting times are approximate and based on a fixed average consultation duration."
  }
}
```

### 4. Get Queue Status Summary
- `GET /api/queue/status` (optional query: `?department=Cardiology`)
- Response `200`:
```json
{
  "ok": true,
  "data": {
    "currentPatient": { "...patient or null" },
    "waitingPatients": [ "...waiting patients" ],
    "summary": {
      "totalRegistered": 3,
      "activeCount": 2,
      "waitingCount": 1,
      "calledCount": 0,
      "inProgressCount": 1,
      "completedCount": 1,
      "cancelledCount": 0,
      "averageConsultationMinutes": 10,
      "estimatedMaxWaitMinutes": 10,
      "isApproximate": true,
      "note": "Estimated waiting times are approximate and based on a fixed average consultation duration."
    }
  }
}
```

### 5. Get Patient by ID
- `GET /api/queue/:id`
- Response `200`:
```json
{
  "ok": true,
  "data": { "...patient" }
}
```

### 6. Call Next Waiting Patient
- `PATCH /api/queue/next` (optional query or body `department`)
- Transitions the next `waiting` patient to `in_progress`.
- Response `200`:
```json
{
  "ok": true,
  "message": "Called patient Q-001",
  "data": { "...patient" }
}
```
- Response `404` when no waiting patients exist:
```json
{
  "ok": false,
  "error": "No waiting patients in queue",
  "data": null
}
```

### 7. Complete Patient
- `PATCH /api/queue/:id/complete`
- Response `200`:
```json
{
  "ok": true,
  "message": "Patient Q-001 marked as completed",
  "data": { "...patient" }
}
```

### 8. Cancel Patient
- `PATCH /api/queue/:id/cancel`
- Response `200`:
```json
{
  "ok": true,
  "message": "Patient Q-002 cancelled",
  "data": { "...patient" }
}
```

## Error Response Format

All `4xx`/`5xx` errors return:
```json
{
  "ok": false,
  "error": "Human-readable error message"
}
```
