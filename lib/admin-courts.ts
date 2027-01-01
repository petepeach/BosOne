/** A court in the list for Admin. */
export type AdminCourt = {
  id: number;
  name: string;
  district: string;
  /** Such as 2026-12-03 */
  checkedOn: string;
  hidden: boolean;
};

export const ADMIN_COURTS = "/admin/courts";

const thai = new Intl.Collator("th");

/** The courts that were not checked for the longest time come first. */
export const sortByLastCheck = (courts: AdminCourt[]) =>
  [...courts].sort((a, b) => a.checkedOn.localeCompare(b.checkedOn) || thai.compare(a.name, b.name) || a.id - b.id);

const plain = (text: string) => text.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();

/** Finds courts by any part of the name. */
export function searchByName<T extends { name: string }>(courts: T[], text: string) {
  const wanted = plain(text);
  return courts.filter(({ name }) => plain(name).includes(wanted));
}

/** The number in an address or a request, or null when it cannot be a court. */
export const readCourtId = (value: unknown) => (/^[1-9]\d{0,14}$/.test(String(value)) ? Number(value) : null);
