import { SET_TYPE_LABELS, type SetType } from "@/lib/set-types";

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

// Second line of a set row. Insert sets show their insert name; everything else
// names its kind, so every row in a list has the same two-line shape.
export function setSubtitle(set: { set_type: SetType; insert_set_name: string | null }): string {
  if (set.insert_set_name) return set.insert_set_name;
  return set.set_type === "base" ? "Base Set" : SET_TYPE_LABELS[set.set_type];
}
