import cors from 'cors';
import express from 'express';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import apiRouter from './routes/index.js';

const app = express();

const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';

app.use(cors({ origin: clientUrl }));
app.use(express.json());

app.get('/', (_req, res) => {
  res.json({ ok: true, message: 'MediQ API is running' });
});

app.use('/api', apiRouter);

app.use(notFound);
app.use(errorHandler);

export default app;
