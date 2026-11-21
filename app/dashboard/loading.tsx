import {
    PageHeaderSkeleton,
    MetricGridSkeleton,
    ChartCardSkeleton,
} from "@/components/navigation/route-skeleton";

export default function DashboardLoading() {
    return (
        <div className="space-y-6">
            <PageHeaderSkeleton subtitle={true} />
            <MetricGridSkeleton count={4} />
            <ChartCardSkeleton height="h-72" />
        </div>
    );
}
