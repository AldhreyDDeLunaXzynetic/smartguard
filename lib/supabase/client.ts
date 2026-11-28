import { createBrowserClient } from "@supabase/ssr";

const PERSISTENT_COOKIE_MAX_AGE_S = 60 * 60 * 24 * 365; // 1 year

export function createClient() {
  const isSecure =
    typeof window !== "undefined" && window.location.protocol === "https:";

  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookieOptions: {
        path: "/",
        sameSite: "lax",
        maxAge: PERSISTENT_COOKIE_MAX_AGE_S,
        secure: isSecure,
      },
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    }
  );
}
