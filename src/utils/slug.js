export const slugify = (value) =>
  value
    .toString()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");

export const uniqueSlug = (base, usedSlugs) => {
  const clean = slugify(base) || "place";
  let candidate = clean;
  let index = 2;

  while (usedSlugs.has(candidate)) {
    candidate = `${clean}-${index}`;
    index += 1;
  }

  usedSlugs.add(candidate);
  return candidate;
};
