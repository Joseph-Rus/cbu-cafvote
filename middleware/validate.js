const { DIETARY_TAGS, MEAL_PERIODS } = require('../db');

// form fields can come in as arrays or be missing, so anything that isn't a string becomes ''
function asString(val) {
  return typeof val === 'string' ? val : '';
}

function cleanText(val, maxLen = 200) {
  return asString(val).trim().replace(/\s+/g, ' ').slice(0, maxLen);
}

function cleanMultiline(val, maxLen = 800) {
  return asString(val).replace(/\r\n/g, '\n').trim().slice(0, maxLen);
}

function isValidEmail(email) {
  return email.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function parsePositiveInt(val) {
  const str = typeof val === 'number' ? String(val) : asString(val).trim();
  if (!/^\d+$/.test(str)) return null;
  const n = Number.parseInt(str, 10);
  return n > 0 ? n : null;
}

function parseDietaryList(raw) {
  const list = Array.isArray(raw) ? raw : [raw];
  return list.filter((tag) => DIETARY_TAGS.includes(tag));
}

function parseAllergenString(raw) {
  return asString(raw)
    .split(',')
    .map((item) => cleanText(item, 40))
    .filter(Boolean)
    .slice(0, 10);
}

function isValidMealPeriod(val) {
  return MEAL_PERIODS.includes(val);
}

function escapeCsvCell(val) {
  const str = val === null || val === undefined ? '' : String(val);
  // a cell starting with = + - @ runs as a formula in Excel and Sheets
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

module.exports = {
  asString,
  cleanText,
  cleanMultiline,
  isValidEmail,
  parsePositiveInt,
  parseDietaryList,
  parseAllergenString,
  isValidMealPeriod,
  escapeCsvCell
};
