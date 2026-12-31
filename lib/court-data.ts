import { createClient } from "@supabase/supabase-js";
import { sortByName, type Court } from "./courts";

const PAGE = 1000; // the most rows the database sends at once
const TIMEOUT_MS = 8000;

/**
 * Every court that is not hidden, sorted by name. The database leaves out hidden courts itself.
 * Runs on the server only: the settings have no NEXT_PUBLIC_ prefix, so a browser never gets them.
 */
export async function getCourts(): Promise<Court[]> {
  const { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: key } = process.env;
  if (!url || !key) throw new Error("Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY. See README.md.");
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  const courts: Court[] = [];
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  for (;;) {
    const { data, error } = await db
      .from("courts")
      .select("id, name, district, address, openingHours:opening_hours, price, checkedOn:checked_on, latitude, longitude")
      .order("id")
      .range(courts.length, courts.length + PAGE - 1)
      .retry(false) // the person has a button to try again
      .abortSignal(signal);
    if (error) throw new Error(`Reading courts failed: ${error.message}`);
    courts.push(...data);
    if (data.length < PAGE) return sortByName(courts);
  }
}
