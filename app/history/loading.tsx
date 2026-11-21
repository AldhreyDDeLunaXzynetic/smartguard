import {
    PageHeaderSkeleton,
    ChartCardSkeleton,
    ListSkeleton,
} from "@/components/navigation/route-skeleton";

export default function HistoryLoading() {
    return (
        <div className="space-y-6">
            <PageHeaderSkeleton subtitle={true} />
            <ChartCardSkeleton height="h-72" />
            <ListSkeleton count={5} />
        </div>
    );
}
