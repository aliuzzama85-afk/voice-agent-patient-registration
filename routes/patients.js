const express = require('express');
const router = express.Router();
const patientService = require('../services/patientService');

const envelope = (data, error = null) => ({ data, error });

router.get('/', (req, res) => {
  const { last_name, date_of_birth, phone_number } = req.query;
  const patients = patientService.list({ last_name, date_of_birth, phone_number });
  res.status(200).json(envelope(patients));
});

router.get('/:id', (req, res) => {
  const patient = patientService.getById(req.params.id);
  if (!patient) return res.status(404).json(envelope(null, 'Patient not found'));
  res.status(200).json(envelope(patient));
});

router.post('/', (req, res) => {
  const result = patientService.create(req.body || {});
  if (!result.ok) {
    if (result.serverError) return res.status(500).json(envelope(null, result.errors.join('; ')));
    return res.status(422).json(envelope(null, result.errors.join('; ')));
  }
  console.log(`[${new Date().toISOString()}] PATIENT CREATED via REST API:`, JSON.stringify(result.patient));
  res.status(201).json(envelope(result.patient));
});

router.put('/:id', (req, res) => {
  const result = patientService.update(req.params.id, req.body || {});
  if (!result.ok) {
    if (result.notFound) return res.status(404).json(envelope(null, 'Patient not found'));
    if (result.serverError) return res.status(500).json(envelope(null, result.errors.join('; ')));
    return res.status(422).json(envelope(null, result.errors.join('; ')));
  }
  console.log(`[${new Date().toISOString()}] PATIENT UPDATED via REST API:`, JSON.stringify(result.patient));
  res.status(200).json(envelope(result.patient));
});

router.delete('/:id', (req, res) => {
  const result = patientService.softDelete(req.params.id);
  if (!result.ok) {
    if (result.notFound) return res.status(404).json(envelope(null, 'Patient not found'));
    return res.status(500).json(envelope(null, 'delete failed'));
  }
  console.log(`[${new Date().toISOString()}] PATIENT SOFT-DELETED via REST API: ${req.params.id}`);
  res.status(200).json(envelope({ patient_id: req.params.id, deleted: true }));
});

module.exports = router;
