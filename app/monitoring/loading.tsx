import {
    PageHeaderSkeleton,
    MetricGridSkeleton,
    ChartCardSkeleton,
} from "@/components/navigation/route-skeleton";

export default function MonitoringLoading() {
    return (
        <div className="space-y-6">
            <PageHeaderSkeleton subtitle={true} />
            <MetricGridSkeleton count={4} />
            <ChartCardSkeleton height="h-80" />
        </div>
    );
}
