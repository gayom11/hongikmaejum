
import { createClient } from "@supabase/supabase-js";
// Public project URL and browser key. RLS controls access to student data.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://htdjgythugjlgsjkrasr.supabase.co";
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh0ZGpneXRodWdqbGdzamtyYXNyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc0OTE1NDcsImV4cCI6MjExMzA2NzU0N30.DwUXRMnJtY_mUAawEtFZZl4D56bQ_w7oRa6qAp493Fo";
export const isConfigured = Boolean(url && key);
export const supabase = isConfigured ? createClient(url!, key!) : null;
export const adminSupabase = isConfigured ? createClient(url!, key!, {
  auth: { storageKey: "hongik-store-admin-session", detectSessionInUrl: false },
}) : null;
