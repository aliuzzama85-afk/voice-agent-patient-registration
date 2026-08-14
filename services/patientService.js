const { v4: uuidv4 } = require('uuid');
const db = require('../db/database');
const { validatePatient, digitsOnly } = require('../middleware/validators');

const ALLOWED_FIELDS = ['first_name','last_name','date_of_birth','sex','phone_number','email',
  'address_line_1','address_line_2','city','state','zip_code','insurance_provider',
  'insurance_member_id','preferred_language','emergency_contact_name','emergency_contact_phone'];

function pick(obj, fields) {
  const out = {};
  for (const f of fields) if (obj[f] !== undefined) out[f] = obj[f];
  return out;
}

function findByPhone(phone) {
  const clean = digitsOnly(phone);
  return db.prepare(`SELECT * FROM patients WHERE phone_number = ? AND deleted_at IS NULL`).get(clean);
}

function getById(id) {
  return db.prepare(`SELECT * FROM patients WHERE patient_id = ? AND deleted_at IS NULL`).get(id);
}

function list(filters = {}) {
  let sql = `SELECT * FROM patients WHERE deleted_at IS NULL`;
  const params = [];
  if (filters.last_name) { sql += ` AND last_name = ?`; params.push(filters.last_name); }
  if (filters.date_of_birth) { sql += ` AND date_of_birth = ?`; params.push(filters.date_of_birth); }
  if (filters.phone_number) { sql += ` AND phone_number = ?`; params.push(digitsOnly(filters.phone_number)); }
  sql += ` ORDER BY created_at DESC`;
  return db.prepare(sql).all(...params);
}

function create(data) {
  const { valid, errors, normalized } = validatePatient(data, false);
  if (!valid) return { ok: false, errors };

  const clean = pick(normalized, ALLOWED_FIELDS);
  const id = uuidv4();
  const now = new Date().toISOString();

  try {
    db.prepare(`
      INSERT INTO patients (patient_id, first_name, last_name, date_of_birth, sex, phone_number,
        email, address_line_1, address_line_2, city, state, zip_code, insurance_provider,
        insurance_member_id, preferred_language, emergency_contact_name, emergency_contact_phone,
        created_at, updated_at)
      VALUES (@patient_id, @first_name, @last_name, @date_of_birth, @sex, @phone_number,
        @email, @address_line_1, @address_line_2, @city, @state, @zip_code, @insurance_provider,
        @insurance_member_id, @preferred_language, @emergency_contact_name, @emergency_contact_phone,
        @created_at, @updated_at)
    `).run({
      patient_id: id,
      email: null, address_line_2: null, insurance_provider: null, insurance_member_id: null,
      preferred_language: 'English', emergency_contact_name: null, emergency_contact_phone: null,
      ...clean,
      created_at: now, updated_at: now,
    });
  } catch (e) {
    return { ok: false, errors: [`database write failed: ${e.message}`], serverError: true };
  }

  return { ok: true, patient: getById(id) };
}

function update(id, data) {
  const existing = getById(id);
  if (!existing) return { ok: false, notFound: true };

  const { valid, errors, normalized } = validatePatient(data, true);
  if (!valid) return { ok: false, errors };

  const clean = pick(normalized, ALLOWED_FIELDS);
  const now = new Date().toISOString();
  const merged = { ...existing, ...clean, updated_at: now };

  try {
    db.prepare(`
      UPDATE patients SET first_name=@first_name, last_name=@last_name, date_of_birth=@date_of_birth,
        sex=@sex, phone_number=@phone_number, email=@email, address_line_1=@address_line_1,
        address_line_2=@address_line_2, city=@city, state=@state, zip_code=@zip_code,
        insurance_provider=@insurance_provider, insurance_member_id=@insurance_member_id,
        preferred_language=@preferred_language, emergency_contact_name=@emergency_contact_name,
        emergency_contact_phone=@emergency_contact_phone, updated_at=@updated_at
      WHERE patient_id=@patient_id
    `).run({ ...merged, patient_id: id });
  } catch (e) {
    return { ok: false, errors: [`database write failed: ${e.message}`], serverError: true };
  }

  return { ok: true, patient: getById(id) };
}

function softDelete(id) {
  const existing = getById(id);
  if (!existing) return { ok: false, notFound: true };
  const now = new Date().toISOString();
  db.prepare(`UPDATE patients SET deleted_at = ? WHERE patient_id = ?`).run(now, id);
  return { ok: true };
}

module.exports = { list, getById, create, update, softDelete, findByPhone };
