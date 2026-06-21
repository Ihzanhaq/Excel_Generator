import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import parseRoutes from './routes/parseRoutes.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(
  cors({
    origin: ['http://localhost:5173', 'http://127.0.0.1:5173'],
  })
);
app.use(express.json({ limit: '10mb' }));

app.use('/api', parseRoutes);

app.get('/api/health', (_req, res) => {
  res.json({ success: true, message: 'Server is running' });
});

app.use((err, _req, res, _next) => {
  const message =
    err.message === 'Only PDF files allowed'
      ? 'Only PDF files allowed'
      : err.message || 'Internal server error';

  const status = err.message === 'Only PDF files allowed' ? 400 : 500;

  res.status(status).json({ success: false, error: message });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
