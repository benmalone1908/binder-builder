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

// Single-line label for a set in a list. Most set names already include their
// insert name ("Topps Series 1 - Stars of MLB"); it is appended only when missing,
// so dropping the old second line never hides which insert a row is.
export function setRowName(set: { name: string; insert_set_name: string | null }, groupYear?: number): string {
  const name = groupYear === undefined ? set.name : setNameInYearGroup(set, groupYear);
  const insert = set.insert_set_name?.trim();
  return insert && !name.toLowerCase().includes(insert.toLowerCase()) ? `${name} - ${insert}` : name;
}
