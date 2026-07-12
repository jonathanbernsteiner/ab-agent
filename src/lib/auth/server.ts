import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { config } from "@/lib/config";
import { getSupabase } from "@/lib/supabase";

// A Supabase client bound to the request cookies (anon key, RLS applies). Used
// only for the auth session — all business data goes through the service-role
// client in supabase.ts, scoped by company via the tenant context.
export async function createSupabaseServerClient() {
  const cookieStore = await cookies();
  return createServerClient(
    config.supabase.url(),
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Called from a Server Component (read-only cookies) — the middleware
            // refresh handles writing the rotated session, so this is safe to ignore.
          }
        },
      },
    },
  );
}

export interface Profile {
  id: string;
  company_id: string | null;
  name: string | null;
  email: string | null;
  role: string;
}

export interface Company {
  id: string;
  name: string;
  intake_email: string | null;
  overdue_days: number;
  level2_days: number;
}

export interface SessionContext {
  userId: string;
  email: string | null;
  profile: Profile;
  company: Company;
}

// The authenticated user plus their profile + company, or null if not signed in
// (or signed in without a completed profile/company). Profile/company are read
// with the service-role client for reliability (avoids RLS edge cases on the
// bootstrap path); the identity itself comes from the verified session.
export async function getSession(): Promise<SessionContext | null> {
  const sb = await createSupabaseServerClient();
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) return null;

  const admin = getSupabase();
  const { data: profile } = await admin
    .from("profiles")
    .select("id, company_id, name, email, role")
    .eq("id", user.id)
    .limit(1)
    .single();
  if (!profile || !profile.company_id) return null;

  const { data: company } = await admin
    .from("companies")
    .select("id, name, intake_email, overdue_days, level2_days")
    .eq("id", profile.company_id)
    .limit(1)
    .single();
  if (!company) return null;

  return {
    userId: user.id,
    email: user.email ?? null,
    profile: profile as Profile,
    company: company as Company,
  };
}
