import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

const PERSISTENT_COOKIE_MAX_AGE_S = 60 * 60 * 24 * 365; // 1 year

export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },

        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(
              ({ name, value, options }) => {
                const isClearing = !value || options?.maxAge === 0;
                cookieStore.set(name, value, {
                  ...options,
                  path: options?.path ?? "/",
                  sameSite: options?.sameSite ?? "lax",
                  ...(isClearing ? {} : { maxAge: PERSISTENT_COOKIE_MAX_AGE_S }),
                });
              }
            );
          } catch {
            // Cookie refresh is handled by proxy.ts.
          }
        },
      },
    }
  );
}