import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import {
  PROXY_USER_HEADER,
  verifyProxyUser,
  type VerifiedProxyUser,
} from "@/lib/auth/proxy-user";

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

/**
 * Resolves the authenticated user once per RSC request, preferring the short-lived
 * HMAC-signed header already verified by proxy.ts before falling back to Supabase Auth.
 */
export const getServerUser = cache(
  async (
    supabaseClient?: Awaited<ReturnType<typeof createClient>>,
  ): Promise<{ user: VerifiedProxyUser | null; error: unknown }> => {
    try {
      const headerStore = await headers();
      const signedHeader = headerStore.get(PROXY_USER_HEADER);
      const proxiedUser = await verifyProxyUser(signedHeader);
      if (proxiedUser) {
        return { user: proxiedUser, error: null };
      }
    } catch {
      // Fallback to direct Supabase Auth verification outside request headers context.
    }

    const client = supabaseClient ?? (await createClient());
    const {
      data: { user },
      error,
    } = await client.auth.getUser();

    if (error || !user) {
      return { user: null, error: error ?? null };
    }

    return {
      user: {
        id: user.id,
        ...(typeof user.email === "string" ? { email: user.email } : {}),
        created_at: user.created_at,
        user_metadata:
          (user.user_metadata as Record<string, unknown> | undefined) ?? {},
      },
      error: null,
    };
  },
);