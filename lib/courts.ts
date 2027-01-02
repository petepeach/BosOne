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

/** What the page of one court shows as well. */
export type CourtDetails = Court & { phone: string | null };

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
export const pictureOf = <T extends Pick<Court, "id">>(court: T) => `/courts/${court.id % 5}.svg`;

/** The number in the address of a court's page, or null when it cannot be one. */
export const courtId = (text: string) => (/^[1-9]\d{0,14}$/.test(text) ? Number(text) : null);

/**
 * The link that calls a court, or null when the text holds no number. The text may hold more than one number,
 * an extension or a range such as "02-000-0001-2", so this takes the first number and cuts it at its full length:
 * 9 digits for a Thai landline and 10 for a mobile phone.
 */
export function callLink(phone: string | null) {
  for (const [part] of (phone ?? "").matchAll(/\+?\d[\d\s().-]*/g)) {
    const digits = part.replace(/\D/g, "");
    if (digits.length < 4) continue;
    if (part.startsWith("+")) return `tel:+${digits}`;
    return `tel:${digits.startsWith("0") ? digits.slice(0, /^0[2-57]/.test(digits) ? 9 : 10) : digits}`;
  }
  return null;
}

export const fullAddress = ({ address, district }: Court) => `${address} เขต${district} กรุงเทพฯ`;

/** Where the court is on the map, such as "13.77,100.64", or null when that is not known. */
export const mapPlace = ({ latitude, longitude }: Pick<Court, "latitude" | "longitude">) =>
  latitude === null || longitude === null ? null : `${latitude},${longitude}`;

/** Google Maps at this place. A phone opens it in the map app. */
export const mapLink = (place: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`;

/** The same place as a map inside our own page. The browser sees the key, so Google must accept it from our site only. */
export const mapEmbed = (place: string, key: string) =>
  `https://www.google.com/maps/embed/v1/place?${new URLSearchParams({ key, q: place, language: "th", region: "TH" })}`;
