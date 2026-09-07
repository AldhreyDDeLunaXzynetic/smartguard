import SmartGuardLanding from "@/components/landing/smartguard-landing";

import {
    createClient,
} from "@/lib/supabase/server";

export default async function HomePage() {
    const supabase =
        await createClient();

    const {
        data: {
            user,
        },
    } =
        await supabase.auth.getUser();

    return (
        <SmartGuardLanding
            signedIn={
                Boolean(
                    user,
                )
            }
        />
    );
}