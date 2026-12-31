import { createClient } from "@supabase/supabase-js";
import { sortByName, type Court, type CourtDetails } from "./courts";

const PAGE = 1000; // the most rows the database sends at once
const TIMEOUT_MS = 8000;

const COLUMNS = "id, name, district, address, openingHours:opening_hours, price, checkedOn:checked_on";

/** Runs on the server only: the settings have no NEXT_PUBLIC_ prefix, so a browser never gets them. */
function connect() {
  const { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: key } = process.env;
  if (!url || !key) throw new Error("Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY. See README.md.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Every court that is not hidden, sorted by name. The database leaves out hidden courts itself. */
export async function getCourts(): Promise<Court[]> {
  const db = connect();
  const courts: Court[] = [];
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  for (;;) {
    const { data, error } = await db
      .from("courts")
      .select(COLUMNS)
      .order("id")
      .range(courts.length, courts.length + PAGE - 1)
      .retry(false) // the person has a button to try again
      .abortSignal(signal);
    if (error) throw new Error(`Reading courts failed: ${error.message}`);
    courts.push(...data);
    if (data.length < PAGE) return sortByName(courts);
  }
}

/** One court, or null when it does not exist or is hidden. The database gives the same answer for both. */
export async function getCourt(id: number): Promise<CourtDetails | null> {
  const { data, error } = await connect()
    .from("courts")
    .select(`${COLUMNS}, phone, latitude, longitude`)
    .eq("id", id)
    .limit(1)
    .retry(false)
    .abortSignal(AbortSignal.timeout(TIMEOUT_MS));
  if (error) throw new Error(`Reading a court failed: ${error.message}`);
  return data[0] ?? null;
}
