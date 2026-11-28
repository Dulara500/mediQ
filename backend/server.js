import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import queueRouter from './routes/queue.js';

const app = express();

const PORT = Number(process.env.PORT) || 5000;
const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';

app.use(cors({ origin: clientUrl }));
app.use(express.json());

// Health-check endpoints
app.get('/', (_req, res) => {
  res.json({
    ok: true,
    service: 'mediq-backend',
    message: 'MediQueue API is running',
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'mediq-backend',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
  });
});

app.use('/api/queue', queueRouter);

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    ok: false,
    error: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// Global error handler (including malformed JSON payloads)
app.use((err, _req, res, _next) => {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({
      ok: false,
      error: 'Invalid JSON request body',
    });
  }

  const status = err.status || 500;
  return res.status(status).json({
    ok: false,
    error: err.message || 'Internal server error',
  });
});

if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`MediQueue backend listening on http://localhost:${PORT}`);
  });
}

export default app;
