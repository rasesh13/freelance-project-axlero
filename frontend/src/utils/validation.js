export function isValidEmail(value) {
  return typeof value === 'string' &&
    /^[^\s@]+@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/.test(value);
}

export function isPositiveFiniteNumber(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return false;
  if (typeof value === 'string' && !value.trim()) return false;
  const number = Number(value);
  return Number.isFinite(number) && number > 0;
}

export function isValidProposalBid(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return false;
  const text = String(value).trim();
  return /^\d+(?:\.\d{1,2})?$/.test(text) && isPositiveFiniteNumber(text);
}
