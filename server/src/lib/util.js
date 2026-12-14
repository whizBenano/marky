export class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const slugify = (s) =>
  String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Tiny validator. rules: { field: { required, type: 'string'|'int'|'bool'|'email', min, max } }
 * Returns a cleaned object containing only known fields; throws HttpError(400) on failure.
 */
export function validate(body, rules, { partial = false } = {}) {
  const out = {};
  const errors = {};
  for (const [field, rule] of Object.entries(rules)) {
    let v = body?.[field];
    if (typeof v === 'string') v = v.trim();
    const missing = v === undefined || v === null || v === '';
    if (missing) {
      if (rule.required && !partial) errors[field] = 'is required';
      else if (!partial && rule.default !== undefined) out[field] = rule.default;
      else if (body && field in body) out[field] = null;
      continue;
    }
    switch (rule.type) {
      case 'int':
        v = Number(v);
        if (!Number.isInteger(v)) { errors[field] = 'must be a whole number'; continue; }
        if (rule.min !== undefined && v < rule.min) { errors[field] = `must be at least ${rule.min}`; continue; }
        if (rule.max !== undefined && v > rule.max) { errors[field] = `must be at most ${rule.max}`; continue; }
        break;
      case 'bool':
        if (typeof v !== 'boolean') { errors[field] = 'must be true or false'; continue; }
        break;
      case 'email':
        if (typeof v !== 'string' || !EMAIL_RE.test(v)) { errors[field] = 'must be a valid email'; continue; }
        v = v.toLowerCase();
        break;
      default:
        if (typeof v !== 'string') { errors[field] = 'must be text'; continue; }
        if (rule.min && v.length < rule.min) { errors[field] = `must be at least ${rule.min} characters`; continue; }
        if (rule.max && v.length > rule.max) { errors[field] = `must be at most ${rule.max} characters`; continue; }
    }
    out[field] = v;
  }
  if (Object.keys(errors).length) {
    const err = new HttpError(400, 'Please check the highlighted fields.', 'VALIDATION');
    err.fields = errors;
    throw err;
  }
  return out;
}

export const addressRules = {
  address_line: { required: true, max: 300 },
  city: { required: true, max: 100 },
  state: { required: true, max: 100 },
  landmark: { max: 200 },
};

/** Fields of a user that are safe to send to the client. */
export function publicUser(u) {
  return {
    id: u.id,
    full_name: u.full_name,
    email: u.email,
    phone: u.phone,
    role: u.role,
    address_line: u.address_line,
    city: u.city,
    state: u.state,
    landmark: u.landmark,
    address_updated_at: u.address_updated_at,
    service_area: u.service_area,
    is_active: u.is_active,
    created_at: u.created_at,
  };
}
