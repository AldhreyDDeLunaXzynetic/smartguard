import {
    PageHeaderSkeleton,
    MetricGridSkeleton,
    ListSkeleton,
} from "@/components/navigation/route-skeleton";

export default function AlertsLoading() {
    return (
        <div className="space-y-6">
            <PageHeaderSkeleton subtitle={true} />
            <MetricGridSkeleton count={3} />
            <ListSkeleton count={6} />
        </div>
    );
}
