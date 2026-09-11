"use client";

import { useEffect } from "react";

export default function GlobalError({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    useEffect(() => {
        console.error("SmartGuard application error:", error);
    }, [error]);

    return (
        <div className="flex min-h-[60vh] flex-col items-center justify-center p-6 text-center">
            <h2 className="text-2xl font-bold text-[#17211D]">Something went wrong</h2>
            <p className="mt-2 max-w-md text-sm text-[#66736E]">
                {error.message || "An unexpected error occurred in the application."}
            </p>
            <button
                type="button"
                onClick={() => reset()}
                className="mt-4 rounded-lg bg-[#007A58] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#006649]"
            >
                Try again
            </button>
        </div>
    );
}
