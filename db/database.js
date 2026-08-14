const Database = require('better-sqlite3');
const path = require('path');

const dbPath = process.env.DB_PATH || path.join(__dirname, '..', 'patients.db');
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');

db.exec(`
CREATE TABLE IF NOT EXISTS patients (
  patient_id TEXT PRIMARY KEY,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  date_of_birth TEXT NOT NULL,
  sex TEXT NOT NULL CHECK (sex IN ('Male','Female','Other','Decline to Answer')),
  phone_number TEXT NOT NULL,
  email TEXT,
  address_line_1 TEXT NOT NULL,
  address_line_2 TEXT,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  zip_code TEXT NOT NULL,
  insurance_provider TEXT,
  insurance_member_id TEXT,
  preferred_language TEXT DEFAULT 'English',
  emergency_contact_name TEXT,
  emergency_contact_phone TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_patients_phone ON patients(phone_number);
CREATE INDEX IF NOT EXISTS idx_patients_last_name ON patients(last_name);
CREATE INDEX IF NOT EXISTS idx_patients_dob ON patients(date_of_birth);
`);

// Seed 1 demo record if table empty
const count = db.prepare('SELECT COUNT(*) c FROM patients').get().c;
if (count === 0) {
  const { v4: uuidv4 } = require('uuid');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO patients (patient_id, first_name, last_name, date_of_birth, sex, phone_number,
      email, address_line_1, city, state, zip_code, preferred_language, created_at, updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `).run(uuidv4(), 'Jane', 'Doe', '1990-05-14', 'Female', '5551234567',
    'jane.doe@example.com', '123 Main St', 'Springfield', 'IL', '62704', 'English', now, now);
}

module.exports = db;
