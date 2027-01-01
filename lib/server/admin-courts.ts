import { sortByLastCheck, type AdminCourt } from "@/lib/admin-courts";
import type { CourtValues } from "@/lib/court-form";
import { adminClient } from "./supabase";

const PAGE = 1000; // the most rows the database sends at once
const TIMEOUT_MS = 8000;

/** Every court, hidden ones too. Only for Admin: check who asks before calling this. */
export async function getAllCourts(): Promise<AdminCourt[]> {
  const db = adminClient();
  const courts: AdminCourt[] = [];
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  for (;;) {
    const { data, error } = await db
      .from("courts")
      .select("id, name, district, checkedOn:checked_on, hidden:is_hidden")
      .order("id")
      .range(courts.length, courts.length + PAGE - 1)
      .retry(false)
      .abortSignal(signal);
    if (error) throw new Error(`Reading all courts failed: ${error.message}`);
    courts.push(...data);
    if (data.length < PAGE) return sortByLastCheck(courts);
  }
}

/** One court to change, hidden or not, or null. Only for Admin: check who asks before calling this. */
export async function getCourtToEdit(id: number): Promise<CourtValues | null> {
  const { data, error } = await adminClient()
    .from("courts")
    .select("name, district, address, checkedOn:checked_on, phone, openingHours:opening_hours, price, latitude, longitude")
    .eq("id", id)
    .limit(1)
    .retry(false)
    .abortSignal(AbortSignal.timeout(TIMEOUT_MS));
  if (error) throw new Error(`Reading a court failed: ${error.message}`);
  return data[0] ?? null;
}

export type Refusal = "not_admin" | "no_court" | "same_name";
const REFUSALS: readonly string[] = ["not_admin", "no_court", "same_name"] satisfies Refusal[];
/** What the database refused, or nothing when it did what was asked. */
function refusal(error: { message: string } | null): Refusal | undefined {
  if (!error) return;
  if (REFUSALS.includes(error.message)) return error.message as Refusal;
  throw new Error(error.message);
}

/** Adds a court when `id` is null. `adminId` must come from the login, never from the form. The database checks it again. */
export async function saveCourt(adminId: string, id: number | null, court: CourtValues, sameNameOk: boolean) {
  const { error } = await adminClient().rpc("save_court", {
    p_admin: adminId,
    p_id: id,
    p_name: court.name,
    p_district: court.district,
    p_address: court.address,
    p_checked_on: court.checkedOn,
    p_phone: court.phone,
    p_opening_hours: court.openingHours,
    p_price: court.price,
    p_latitude: court.latitude,
    p_longitude: court.longitude,
    p_same_name_ok: sameNameOk,
  });
  return refusal(error);
}

export async function setCourtHidden(adminId: string, id: number, hidden: boolean) {
  const { error } = await adminClient().rpc("set_court_hidden", { p_admin: adminId, p_id: id, p_hidden: hidden });
  return refusal(error);
}
