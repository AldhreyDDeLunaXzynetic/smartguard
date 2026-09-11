import Link from "next/link";

export default function NotFound() {
    return (
        <div className="flex min-h-[60vh] flex-col items-center justify-center p-6 text-center">
            <h2 className="text-2xl font-bold text-[#17211D]">Page Not Found</h2>
            <p className="mt-2 text-sm text-[#66736E]">
                The requested resource could not be found.
            </p>
            <Link
                href="/dashboard"
                className="mt-4 rounded-lg bg-[#007A58] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#006649]"
            >
                Return to Dashboard
            </Link>
        </div>
    );
}
