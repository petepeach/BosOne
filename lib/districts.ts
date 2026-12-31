/** The 50 districts of Bangkok in Thai alphabetical order. The database has the same list. */
export const DISTRICTS: readonly string[] = [
  "คลองเตย", "คลองสาน", "คลองสามวา", "คันนายาว", "จตุจักร",
  "จอมทอง", "ดอนเมือง", "ดินแดง", "ดุสิต", "ตลิ่งชัน",
  "ทวีวัฒนา", "ทุ่งครุ", "ธนบุรี", "บางกอกน้อย", "บางกอกใหญ่",
  "บางกะปิ", "บางขุนเทียน", "บางเขน", "บางคอแหลม", "บางแค",
  "บางซื่อ", "บางนา", "บางบอน", "บางพลัด", "บางรัก",
  "บึงกุ่ม", "ปทุมวัน", "ประเวศ", "ป้อมปราบศัตรูพ่าย", "พญาไท",
  "พระโขนง", "พระนคร", "ภาษีเจริญ", "มีนบุรี", "ยานนาวา",
  "ราชเทวี", "ราษฎร์บูรณะ", "ลาดกระบัง", "ลาดพร้าว", "วังทองหลาง",
  "วัฒนา", "สวนหลวง", "สะพานสูง", "สัมพันธวงศ์", "สาทร",
  "สายไหม", "หนองแขม", "หนองจอก", "หลักสี่", "ห้วยขวาง",
];

export const isDistrict = (name: string | null | undefined): name is string =>
  typeof name === "string" && DISTRICTS.includes(name);

/** Finds districts by part of the name, with or without the word เขต in front. */
export function searchDistricts(text: string) {
  // NFKC makes ำ typed as one or two characters the same.
  const wanted = text.normalize("NFKC").trim().replace(/^เขต\s*/, "");
  return DISTRICTS.filter((name) => name.normalize("NFKC").includes(wanted));
}
