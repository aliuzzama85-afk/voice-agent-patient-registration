const US_STATES = new Set(['AL','AK','AZ','AR','CA','CO','CT','DE','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY','DC']);
const SEX_VALUES = new Set(['Male', 'Female', 'Other', 'Decline to Answer']);

function digitsOnly(s) { return (s || '').replace(/\D/g, ''); }

function isValidName(s) {
  return typeof s === 'string' && /^[A-Za-z'\-\s]{1,50}$/.test(s.trim()) && s.trim().length >= 1;
}

function isValidDOB(s) {
  if (typeof s !== 'string') return false;
  const d = new Date(s);
  if (isNaN(d.getTime())) return false;
  const now = new Date();
  if (d > now) return false;
  const minDate = new Date('1900-01-01');
  if (d < minDate) return false;
  return true;
}

function normalizeDOB(s) {
  // Accept MM/DD/YYYY or YYYY-MM-DD, normalize to YYYY-MM-DD for storage
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) {
    const [, mm, dd, yyyy] = m;
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
  }
  const d = new Date(s);
  if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  return s;
}

function isValidPhone(s) {
  return digitsOnly(s).length === 10;
}

function isValidEmail(s) {
  if (!s) return true; // optional
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

function isValidState(s) {
  return typeof s === 'string' && US_STATES.has(s.trim().toUpperCase());
}

function isValidZip(s) {
  return typeof s === 'string' && /^\d{5}(-\d{4})?$/.test(s.trim());
}

function isValidSex(s) {
  return SEX_VALUES.has(s);
}

/**
 * Validates a patient payload.
 * @param {object} data
 * @param {boolean} partial - if true (PATCH/PUT-partial), only validate fields present
 * @returns {{valid: boolean, errors: string[], normalized: object}}
 */
function validatePatient(data, partial = false) {
  const errors = [];
  const normalized = { ...data };

  const required = ['first_name', 'last_name', 'date_of_birth', 'sex', 'phone_number',
    'address_line_1', 'city', 'state', 'zip_code'];

  for (const field of required) {
    if (!partial && (data[field] === undefined || data[field] === null || data[field] === '')) {
      errors.push(`${field} is required`);
    }
  }

  if (data.first_name !== undefined && !isValidName(data.first_name)) {
    errors.push('first_name must be 1-50 alphabetic characters (hyphens/apostrophes allowed)');
  }
  if (data.last_name !== undefined && !isValidName(data.last_name)) {
    errors.push('last_name must be 1-50 alphabetic characters (hyphens/apostrophes allowed)');
  }
  if (data.date_of_birth !== undefined) {
    if (!isValidDOB(data.date_of_birth)) {
      errors.push('date_of_birth must be a valid date, not in the future, format MM/DD/YYYY or YYYY-MM-DD');
    } else {
      normalized.date_of_birth = normalizeDOB(data.date_of_birth);
    }
  }
  if (data.sex !== undefined && !isValidSex(data.sex)) {
    errors.push(`sex must be one of: ${[...SEX_VALUES].join(', ')}`);
  }
  if (data.phone_number !== undefined) {
    if (!isValidPhone(data.phone_number)) {
      errors.push('phone_number must be a valid 10-digit U.S. phone number');
    } else {
      normalized.phone_number = digitsOnly(data.phone_number);
    }
  }
  if (data.emergency_contact_phone) {
    if (!isValidPhone(data.emergency_contact_phone)) {
      errors.push('emergency_contact_phone must be a valid 10-digit U.S. phone number');
    } else {
      normalized.emergency_contact_phone = digitsOnly(data.emergency_contact_phone);
    }
  }
  if (data.email !== undefined && !isValidEmail(data.email)) {
    errors.push('email must be a valid email address');
  }
  if (data.address_line_1 !== undefined && (typeof data.address_line_1 !== 'string' || data.address_line_1.trim().length < 1)) {
    errors.push('address_line_1 is required');
  }
  if (data.city !== undefined && (typeof data.city !== 'string' || data.city.trim().length < 1 || data.city.length > 100)) {
    errors.push('city must be 1-100 characters');
  }
  if (data.state !== undefined) {
    if (!isValidState(data.state)) {
      errors.push('state must be a valid 2-letter U.S. state abbreviation');
    } else {
      normalized.state = data.state.trim().toUpperCase();
    }
  }
  if (data.zip_code !== undefined && !isValidZip(data.zip_code)) {
    errors.push('zip_code must be a valid 5-digit or ZIP+4 U.S. format');
  }

  return { valid: errors.length === 0, errors, normalized };
}

module.exports = { validatePatient, isValidPhone, digitsOnly };
