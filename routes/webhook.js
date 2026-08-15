const express = require('express');
const router = express.Router();
const patientService = require('../services/patientService');

// Optional shared-secret check (set VAPI_WEBHOOK_SECRET in env to enable)
function checkSecret(req, res, next) {
  const secret = process.env.VAPI_WEBHOOK_SECRET;
  if (!secret) return next(); // not configured, skip
  const header = req.header('x-vapi-secret');
  if (header !== secret) return res.status(401).json({ error: 'unauthorized' });
  next();
}

function toolResult(toolCallId, result) {
  return { toolCallId, result: typeof result === 'string' ? result : JSON.stringify(result) };
}

router.post('/', checkSecret, (req, res) => {
  try {
    const message = req.body?.message;
    // TEMP DIAGNOSTIC: always log the raw payload shape so we can see exactly what Vapi sends.
    console.log(`[${new Date().toISOString()}] RAW WEBHOOK PAYLOAD:`, JSON.stringify(req.body));

    if (!message || message.type !== 'tool-calls') {
      return res.status(200).json({ results: [] });
    }

    const toolCalls = message.toolCallList || message.toolCalls || [];
    const results = [];

    for (const call of toolCalls) {
      const id = call.id;
      const fnName = call.function?.name || call.name;
      let args = call.function?.arguments ?? call.arguments ?? {};
      if (typeof args === 'string') {
        try { args = JSON.parse(args); } catch { args = {}; }
      }

      console.log(`[${new Date().toISOString()}] VAPI TOOL CALL: ${fnName}`, JSON.stringify(args));

      if (fnName === 'find_patient_by_phone') {
        const existing = args.phone_number ? patientService.findByPhone(args.phone_number) : null;
        if (existing) {
          results.push(toolResult(id, {
            found: true,
            patient_id: existing.patient_id,
            first_name: existing.first_name,
            last_name: existing.last_name,
            message: `Existing patient found: ${existing.first_name} ${existing.last_name}.`,
          }));
        } else {
          results.push(toolResult(id, { found: false, message: 'No existing patient with that phone number.' }));
        }
        continue;
      }

      if (fnName === 'save_patient') {
        // Duplicate detection bonus: if phone matches an existing patient and no patient_id given, flag it
        if (!args.patient_id && args.phone_number) {
          const existing = patientService.findByPhone(args.phone_number);
          if (existing && args.confirm_update !== true) {
            results.push(toolResult(id, {
              status: 'duplicate_found',
              patient_id: existing.patient_id,
              first_name: existing.first_name,
              last_name: existing.last_name,
              message: `We already have a record for ${existing.first_name} ${existing.last_name} with this phone number. Ask the caller if they'd like to update their existing information instead of creating a new record. If yes, call save_patient again with patient_id set to "${existing.patient_id}" and confirm_update true.`,
            }));
            continue;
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
            results.push(toolResult(id, { status: 'error', message: 'Patient ID not found. Treat this as a new registration and call save_patient again without patient_id.' }));
          } else if (result.serverError) {
            console.error(`[${new Date().toISOString()}] DB WRITE FAILED:`, result.errors.join('; '));
            results.push(toolResult(id, { status: 'error', message: 'We hit a technical problem saving your information. Please let the caller know we will need to try again, and offer to retry once.' }));
          } else {
            results.push(toolResult(id, { status: 'validation_error', errors: result.errors, message: `The following fields need correction: ${result.errors.join('; ')}. Ask the caller to clarify only those fields.` }));
          }
          continue;
        }

        console.log(`[${new Date().toISOString()}] PATIENT SAVED via Vapi call:`, JSON.stringify(result.patient));
        results.push(toolResult(id, {
          status: 'success',
          patient_id: result.patient.patient_id,
          message: `Saved successfully for ${result.patient.first_name} ${result.patient.last_name}.`,
        }));
        continue;
      }

      // Unknown tool
      results.push(toolResult(id, { status: 'error', message: `Unknown tool: ${fnName}` }));
    }

    res.status(200).json({ results });
  } catch (err) {
    console.error(`[${new Date().toISOString()}] WEBHOOK HANDLER CRASH:`, err);
    // Never 500 back to Vapi with silence — return a spoken-friendly error per tool call if possible
    const fallbackId = req.body?.message?.toolCallList?.[0]?.id || 'unknown';
    res.status(200).json({
      results: [toolResult(fallbackId, { status: 'error', message: 'Internal error saving data. Apologize to the caller and let them know someone will follow up, or offer to try again.' })],
    });
  }
});

module.exports = router;
