function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 90)
    .replace(/^-|-$/g, '') || 'item';
}

function makeUniqueSlug(baseText, usedSet) {
  const base = slugify(baseText);
  let candidate = base;
  let counter = 2;
  while (usedSet.has(candidate)) {
    candidate = `${base}-${counter}`;
    counter++;
  }
  usedSet.add(candidate);
  return candidate;
}

module.exports = { slugify, makeUniqueSlug };
