function textOr(value, fallback = '') {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return fallback;
}

function finiteNumberOrNull(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !value.trim()) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function nonnegativeNumberOrNull(value) {
  const number = finiteNumberOrNull(value);
  return number !== null && number >= 0 ? number : null;
}

function ratingOrNull(value) {
  const rating = finiteNumberOrNull(value);
  return rating !== null && rating >= 0 && rating <= 5 ? rating : null;
}

function stringArray(value) {
  return Array.isArray(value)
    ? value.filter((item) => typeof item === 'string').map((item) => item.trim()).filter(Boolean)
      .filter((item, index, all) => all.findIndex((candidate) => candidate.toLowerCase() === item.toLowerCase()) === index)
    : [];
}

function objectArray(value) {
  return Array.isArray(value)
    ? value.filter((item) => item && typeof item === 'object' && !Array.isArray(item))
    : [];
}

function booleanValue(value) {
  if (typeof value === 'boolean') return value;
  if (value === 1) return true;
  if (value === 0) return false;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    return normalized === 'true' || normalized === '1';
  }
  return false;
}

export function normalizeTalent(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return null;

  const reviewsCount = finiteNumberOrNull(record.reviewsCount);
  return {
    ...record,
    name: textOr(record.name).trim() || 'Freelancer',
    title: textOr(record.title).trim() || 'Independent Professional',
    location: textOr(record.location).trim() || 'Location not specified',
    rating: ratingOrNull(record.rating),
    reviewsCount: reviewsCount !== null && reviewsCount >= 0 && Number.isSafeInteger(Math.floor(reviewsCount))
      ? Math.floor(reviewsCount) : 0,
    hourlyRate: nonnegativeNumberOrNull(record.hourlyRate),
    skills: stringArray(record.skills),
    category: textOr(record.category),
    experienceLevel: textOr(record.experienceLevel),
    experience: textOr(record.experience),
    avatar: textOr(record.avatar),
    portfolio: objectArray(record.portfolio),
    workHistory: objectArray(record.workHistory),
    reviews: objectArray(record.reviews),
    badges: Array.isArray(record.badges) ? record.badges : [],
    verified: booleanValue(record.verified),
    available: booleanValue(record.available),
  };
}

export function compareFiniteNumbers(left, right, order = 'asc') {
  const leftIsFinite = Number.isFinite(left);
  const rightIsFinite = Number.isFinite(right);
  if (leftIsFinite !== rightIsFinite) return leftIsFinite ? -1 : 1;
  if (!leftIsFinite) return 0;
  return order === 'desc' ? right - left : left - right;
}

export function normalizeProject(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return null;

  const budgetMin = nonnegativeNumberOrNull(record.budgetMin);
  const budgetMax = nonnegativeNumberOrNull(record.budgetMax);

  return {
    ...record,
    title: textOr(record.title).trim() || 'Untitled project',
    description: textOr(record.description),
    skills: stringArray(record.skills),
    budget: textOr(record.budget).trim() || 'Budget not specified',
    budgetMin,
    budgetMax: budgetMin !== null && budgetMax !== null && budgetMax < budgetMin ? null : budgetMax,
    budgetType: textOr(record.budgetType).trim() || 'Not specified',
    duration: textOr(record.duration),
    client: textOr(record.client).trim() || 'Client not specified',
    clientRating: ratingOrNull(record.clientRating),
    clientId: textOr(record.clientId),
    category: textOr(record.category),
    type: textOr(record.type),
    createdAt: textOr(record.createdAt),
    status: textOr(record.status),
  };
}
