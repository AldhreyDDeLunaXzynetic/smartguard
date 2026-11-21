import React from "react";

export function SkeletonBox({
    className = "",
}: {
    className?: string;
}) {
    return (
        <div
            className={`animate-pulse rounded-[10px] bg-[#E8EFEA]/80 dark:bg-white/[0.06] ${className}`}
        />
    );
}

export function PageHeaderSkeleton({
    subtitle = false,
}: {
    subtitle?: boolean;
}) {
    return (
        <div className="rounded-[16px] border border-[#D9E1DE] bg-white p-5 dark:border-white/10 dark:bg-[#111413]">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <SkeletonBox className="h-3 w-24" />
                    <SkeletonBox className="mt-2.5 h-7 w-48" />
                    {subtitle ? <SkeletonBox className="mt-2 h-3.5 w-64" /> : null}
                </div>
                <div className="flex gap-2">
                    <SkeletonBox className="h-10 w-32 rounded-[8px]" />
                </div>
            </div>
        </div>
    );
}

export function MetricGridSkeleton({
    count = 4,
}: {
    count?: number;
}) {
    return (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: count }).map((_, i) => (
                <div
                    key={i}
                    className="rounded-[16px] border border-[#D9E1DE] bg-white p-5 dark:border-white/10 dark:bg-[#111413]"
                >
                    <div className="flex items-center justify-between">
                        <SkeletonBox className="h-3 w-20" />
                        <SkeletonBox className="size-8 rounded-full" />
                    </div>
                    <SkeletonBox className="mt-4 h-8 w-28" />
                    <SkeletonBox className="mt-2 h-3 w-16" />
                </div>
            ))}
        </div>
    );
}

export function ChartCardSkeleton({
    height = "h-72",
}: {
    height?: string;
}) {
    return (
        <div className="rounded-[16px] border border-[#D9E1DE] bg-white p-5 dark:border-white/10 dark:bg-[#111413]">
            <div className="flex items-center justify-between border-b border-[#E8EFEA] pb-4 dark:border-white/5">
                <div>
                    <SkeletonBox className="h-4 w-36" />
                    <SkeletonBox className="mt-1.5 h-3 w-48" />
                </div>
                <SkeletonBox className="h-8 w-24 rounded-[8px]" />
            </div>
            <div className={`mt-5 flex items-end gap-3 ${height}`}>
                {Array.from({ length: 16 }).map((_, i) => (
                    <div
                        key={i}
                        className="flex-1 rounded-t-[4px] bg-[#E8EFEA]/70 dark:bg-white/[0.04]"
                        style={{ height: `${20 + ((i * 19) % 70)}%` }}
                    />
                ))}
            </div>
        </div>
    );
}

export function CardGridSkeleton({
    count = 6,
}: {
    count?: number;
}) {
    return (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: count }).map((_, i) => (
                <div
                    key={i}
                    className="rounded-[16px] border border-[#D9E1DE] bg-white p-5 dark:border-white/10 dark:bg-[#111413]"
                >
                    <div className="flex items-center gap-3">
                        <SkeletonBox className="size-12 rounded-[12px]" />
                        <div className="flex-1">
                            <SkeletonBox className="h-4 w-32" />
                            <SkeletonBox className="mt-1.5 h-3 w-20" />
                        </div>
                        <SkeletonBox className="h-5 w-12 rounded-full" />
                    </div>
                    <div className="mt-5 space-y-2 border-t border-[#E8EFEA] pt-4 dark:border-white/5">
                        <SkeletonBox className="h-3 w-full" />
                        <SkeletonBox className="h-3 w-3/4" />
                    </div>
                </div>
            ))}
        </div>
    );
}

export function ListSkeleton({
    count = 5,
}: {
    count?: number;
}) {
    return (
        <div className="rounded-[16px] border border-[#D9E1DE] bg-white p-5 dark:border-white/10 dark:bg-[#111413]">
            <div className="space-y-4">
                {Array.from({ length: count }).map((_, i) => (
                    <div
                        key={i}
                        className="flex items-center justify-between border-b border-[#E8EFEA] pb-4 last:border-0 dark:border-white/5"
                    >
                        <div className="flex items-center gap-3">
                            <SkeletonBox className="size-10 rounded-full" />
                            <div>
                                <SkeletonBox className="h-4 w-40" />
                                <SkeletonBox className="mt-1 h-3 w-24" />
                            </div>
                        </div>
                        <SkeletonBox className="h-6 w-16 rounded-full" />
                    </div>
                ))}
            </div>
        </div>
    );
}
