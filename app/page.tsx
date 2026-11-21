import SmartGuardLanding from "@/components/landing/smartguard-landing";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";

export default async function HomePage() {
    const cookieStore = await cookies();
    const hasAuthCookie = cookieStore
        .getAll()
        .some((cookie) => cookie.name.startsWith("sb-") && cookie.name.includes("-auth-token"));

    let signedIn = false;
    if (hasAuthCookie) {
        try {
            const supabase = await createClient();
            const {
                data: { user },
            } = await supabase.auth.getUser();
            signedIn = Boolean(user);
        } catch {
            signedIn = false;
        }
    }

    return (
        <SmartGuardLanding
            signedIn={signedIn}
        />
    );
}
