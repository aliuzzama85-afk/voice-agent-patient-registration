const express = require('express');
const router = express.Router();
const patientService = require('../services/patientService');

// Optional shared-secret check (set VAPI_WEBHOOK_SECRET in env to enable)
function checkSecret(req, res, next) {
  const secret = process.env.VAPI_WEBHOOK_SECRET;
  if (!secret) return next();
  const header = req.header('x-vapi-secret');
  if (header !== secret) return res.status(401).json({ error: 'unauthorized' });
  next();
}

// Vapi custom tools can send either:
//   (a) the standard message envelope: { message: { type: 'tool-calls', toolCallList: [...] } }
//   (b) a flat body that IS the arguments object directly (observed in practice for this account)
// This extracts args + optional toolCallId from either shape.
function extractArgs(req) {
  const message = req.body?.message;
  if (message && message.type === 'tool-calls') {
    const call = (message.toolCallList || message.toolCalls || [])[0];
    let args = call?.function?.arguments ?? call?.arguments ?? {};
    if (typeof args === 'string') { try { args = JSON.parse(args); } catch { args = {}; } }
    return { args, toolCallId: call?.id || null, envelope: true };
  }
  // Flat body case: the whole body is the arguments
  return { args: req.body || {}, toolCallId: null, envelope: false };
}

function respond(res, envelope, toolCallId, result) {
  console.log(`[${new Date().toISOString()}] WEBHOOK RESULT:`, JSON.stringify(result));
  if (envelope) {
    return res.status(200).json({ results: [{ toolCallId, result: typeof result === 'string' ? result : JSON.stringify(result) }] });
  }
  // Flat mode: Vapi expects the result object directly as the response body
  return res.status(200).json(result);
}

router.post('/find-patient', checkSecret, (req, res) => {
  try {
    const { args, toolCallId, envelope } = extractArgs(req);
    console.log(`[${new Date().toISOString()}] VAPI TOOL CALL: find_patient_by_phone`, JSON.stringify(args));

    const existing = args.phone_number ? patientService.findByPhone(args.phone_number) : null;
    if (existing) {
      return respond(res, envelope, toolCallId, {
        found: true,
        patient_id: existing.patient_id,
        first_name: existing.first_name,
        last_name: existing.last_name,
        message: `Existing patient found: ${existing.first_name} ${existing.last_name}.`,
      });
    }
    return respond(res, envelope, toolCallId, { found: false, message: 'No existing patient with that phone number.' });
  } catch (err) {
    console.error(`[${new Date().toISOString()}] WEBHOOK HANDLER CRASH (find-patient):`, err);
    return res.status(200).json({ found: false, message: 'Internal error looking up patient.' });
  }
});

router.post('/save-patient', checkSecret, (req, res) => {
  try {
    const { args, toolCallId, envelope } = extractArgs(req);
    console.log(`[${new Date().toISOString()}] VAPI TOOL CALL: save_patient`, JSON.stringify(args));

    if (!args.patient_id && args.phone_number) {
      const existing = patientService.findByPhone(args.phone_number);
      if (existing && args.confirm_update !== true && args.confirm_update !== 'true') {
        return respond(res, envelope, toolCallId, {
          status: 'duplicate_found',
          patient_id: existing.patient_id,
          first_name: existing.first_name,
          last_name: existing.last_name,
          message: `We already have a record for ${existing.first_name} ${existing.last_name} with this phone number. Ask the caller if they'd like to update instead. If yes, call save_patient again with patient_id "${existing.patient_id}" and confirm_update true.`,
        });
      }
    }

    let result;
    if (args.patient_id) {
      result = patientService.update(args.patient_id, args);
    } else {
      result = patientService.create(args);
    }

    if (!result.ok) {
      if (result.notFound) {
        return respond(res, envelope, toolCallId, { status: 'error', message: 'Patient ID not found. Treat as new registration and call save_patient again without patient_id.' });
      }
      if (result.serverError) {
        console.error(`[${new Date().toISOString()}] DB WRITE FAILED:`, result.errors.join('; '));
        return respond(res, envelope, toolCallId, { status: 'error', message: 'We hit a technical problem saving your information. Let the caller know and offer to retry once.' });
      }
      return respond(res, envelope, toolCallId, { status: 'validation_error', errors: result.errors, message: `The following fields need correction: ${result.errors.join('; ')}. Ask the caller to clarify only those fields.` });
    }

    console.log(`[${new Date().toISOString()}] PATIENT SAVED via Vapi call:`, JSON.stringify(result.patient));
    return respond(res, envelope, toolCallId, {
      status: 'success',
      patient_id: result.patient.patient_id,
      message: `Saved successfully for ${result.patient.first_name} ${result.patient.last_name}.`,
    });
  } catch (err) {
    console.error(`[${new Date().toISOString()}] WEBHOOK HANDLER CRASH (save-patient):`, err);
    return res.status(200).json({ status: 'error', message: 'Internal error saving data. Apologize to the caller and offer to try again.' });
  }
});

// Back-compat catch-all at the old path, logs raw payload for diagnosis if anything still hits it.
router.post('/', checkSecret, (req, res) => {
  console.log(`[${new Date().toISOString()}] RAW WEBHOOK PAYLOAD (legacy path /webhook/vapi):`, JSON.stringify(req.body));
  res.status(200).json({ results: [] });
});

module.exports = router;