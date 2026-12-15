
import { createClient } from "@supabase/supabase-js";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const isConfigured = Boolean(url && key);
export const supabase = isConfigured ? createClient(url!, key!) : null;
export const adminSupabase = isConfigured ? createClient(url!, key!, {
  auth: { storageKey: "hongik-store-admin-session", detectSessionInUrl: false },
}) : null;
