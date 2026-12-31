/** What everyone may see about a court. Empty values come as null. */
export type Court = {
  id: number;
  name: string;
  district: string;
  address: string;
  openingHours: string | null;
  price: string | null;
  /** Day the details were last checked, such as 2026-12-03 */
  checkedOn: string;
  /** The position on the map. Both numbers are there, or neither. */
  latitude: number | null;
  longitude: number | null;
};

const thai = new Intl.Collator("th");

export const sortByName = (courts: Court[]) => [...courts].sort((a, b) => thai.compare(a.name, b.name) || a.id - b.id);

export function countByDistrict(courts: Court[]) {
  const counts = new Map<string, number>();
  for (const { district } of courts) counts.set(district, (counts.get(district) ?? 0) + 1);
  return counts;
}

/**
 * Courts for the home page: those with both price and hours, last checked first, one for each district.
 * When that gives too few, the courts checked last fill the rest.
 */
export function recommend(courts: Court[], max = 5) {
  const latest = sortByName(courts).sort((a, b) => b.checkedOn.localeCompare(a.checkedOn));
  const chosen = new Map<string, Court>();
  for (const court of latest) {
    if (court.price && court.openingHours && !chosen.has(court.district)) chosen.set(court.district, court);
  }
  const first = [...chosen.values()];
  return [...first, ...latest.filter((court) => !first.includes(court))].slice(0, max);
}

/** Five drawings, shared by all courts. A court always gets the same one. */
export const pictureOf = (court: Court) => `/courts/${court.id % 5}.svg`;

/** True for "190" or "150-200". False for prices that need words, such as "180 (ก่อน 17:00)". */
export const isShortPrice = (price: string) => /^[\d.,]+(\s*[-–]\s*[\d.,]+)?$/.test(price.trim());
