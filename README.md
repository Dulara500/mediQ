# MediQ — MVP

Starter workspace for the MediQ web application (React + Express, without a database layer).

## Structure

- `backend/` — Express API server (ESM, CORS, dotenv, `/api/health` endpoint, error handling)
- `frontend/` — React + Vite + React Router client with `/api` proxy to the backend

## Getting Started

1. Install dependencies in the root, backend, and frontend:

```bash
npm install
npm install --prefix backend
npm install --prefix frontend
```

2. Run both servers together from the project root:

```bash
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend: `http://localhost:5000` (health check: `GET /api/health`)
