"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function GlobalError({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    useEffect(() => {
        console.error("SmartGuard root layout error:", error);
    }, [error]);

    return (
        <html lang="en">
            <body className="flex min-h-screen flex-col items-center justify-center bg-[#F7F9F8] p-6 text-center antialiased">
                <div className="w-full max-w-md rounded-2xl border border-[#D9E1DE] bg-white p-8 shadow-sm">
                    <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-[#FFF1F1] text-[#9B2424]">
                        <svg
                            className="size-6"
                            fill="none"
                            viewBox="0 0 24 24"
                            strokeWidth="2"
                            stroke="currentColor"
                        >
                            <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
                            />
                        </svg>
                    </div>

                    <h2 className="text-xl font-bold text-[#17211D]">
                        Critical Application Error
                    </h2>

                    <p className="mt-2 text-sm text-[#66736E]">
                        {error.message ||
                            "A fatal error occurred in the core application layout."}
                    </p>

                    {error.digest && (
                        <p className="mt-2 text-xs font-mono text-[#84908B]">
                            Error Code: {error.digest}
                        </p>
                    )}

                    <div className="mt-6 flex flex-col gap-2">
                        <button
                            type="button"
                            onClick={() => reset()}
                            className="w-full rounded-lg bg-[#007A58] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#00664A]"
                        >
                            Reload Application
                        </button>

                        <Link
                            href="/dashboard"
                            className="inline-flex w-full items-center justify-center rounded-lg border border-[#D9E1DE] bg-white px-4 py-2.5 text-sm font-semibold text-[#33413C] transition hover:bg-[#F2F5F4]"
                        >
                            Return to Dashboard
                        </Link>
                    </div>
                </div>
            </body>
        </html>
    );
}
