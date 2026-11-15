// Many set names already carry their year ("2025 Topps Series 1"), so appending
// the year again reads as a typo. These helpers add or strip the year only when
// it is not already visible.

export function nameHasYear(name: string, year: number): boolean {
  return new RegExp(`(^|\\D)${year}(\\D|$)`).test(name);
}

export function setDisplayName(set: { name: string; year: number }, year: number = set.year): string {
  return nameHasYear(set.name, year) ? set.name : `${set.name} ${year}`;
}

// Inside a group already headed by the year, a leading year on the name is noise.
export function setNameInYearGroup(set: { name: string }, groupYear: number): string {
  const stripped = set.name.replace(new RegExp(`^${groupYear}\\s*[-–:]?\\s*`), "");
  return stripped.length > 0 ? stripped : set.name;
}

// Single-line label for a set in a list. Names normally read "Product - Insert", and the
// part after the dash can differ from the insert family ("1989" in the 35th Anniversary run),
// so the insert name is appended only when the name does not single out an insert at all.
export function setRowName(set: { name: string; insert_set_name: string | null }, groupYear?: number): string {
  const name = groupYear === undefined ? set.name : setNameInYearGroup(set, groupYear);
  const insert = set.insert_set_name?.trim();
  if (!insert || name.includes(" - ") || name.toLowerCase().includes(insert.toLowerCase())) return name;
  return `${name} - ${insert}`;
}
