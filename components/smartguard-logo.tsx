import { ShieldCheck } from "lucide-react";

type Props = {
    dark?: boolean;
};

export function SmartGuardLogo({ dark = false }: Props) {
    return (
        <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500 shadow-lg shadow-emerald-500/20">
                <ShieldCheck className="h-6 w-6 text-white" />
            </div>

            <div>
                <div
                    className={`text-xl font-bold tracking-tight ${dark ? "text-white" : "text-slate-950"
                        }`}
                >
                    Smart<span className="text-emerald-500">Guard</span>
                </div>

                <p
                    className={`text-[9px] font-semibold uppercase tracking-[0.22em] ${dark ? "text-slate-500" : "text-slate-400"
                        }`}
                >
                    Intelligent Smart Plug
                </p>
            </div>
        </div>
    );
}