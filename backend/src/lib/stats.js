// Hide any group smaller than `min`, so no one can be identified from a small count
// (e.g. "1 sexual violence report from Sidama in March").
export function suppress(rows, min) {
  const shown = [];
  let hiddenGroups = 0;
  for (const r of rows) {
    if (r.count >= min) shown.push(r);
    else hiddenGroups += 1;
  }
  return { rows: shown, hiddenGroups };
}
