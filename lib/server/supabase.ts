import { createClient } from "@supabase/supabase-js";

export function setting(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing setting: ${name}`);
  return value;
}

/** The answer of the database, or an error. */
export function must<T>({ data, error }: { data: T; error: { message: string } | null }) {
  if (error) throw new Error(error.message);
  return data;
}

const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };

/** Full access to the database. Server only: never pass it, or its key, to a browser. */
export const adminClient = () => createClient(setting("SUPABASE_URL"), setting("SUPABASE_SECRET_KEY"), options);

/** The same rights as a visitor. */
export const publicClient = () => createClient(setting("SUPABASE_URL"), setting("SUPABASE_PUBLISHABLE_KEY"), options);
