require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const patientsRouter = require('./routes/patients');
const webhookRouter = require('./routes/webhook');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

app.use('/patients', patientsRouter);
app.use('/webhook/vapi', webhookRouter);

app.use((req, res) => {
  res.status(404).json({ data: null, error: 'Not found' });
});

app.use((err, req, res, next) => {
  console.error(`[${new Date().toISOString()}] UNHANDLED ERROR:`, err);
  res.status(500).json({ data: null, error: 'Internal server error' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`[${new Date().toISOString()}] Server listening on port ${PORT}`);
});
