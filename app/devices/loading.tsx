import {
    PageHeaderSkeleton,
    CardGridSkeleton,
} from "@/components/navigation/route-skeleton";

export default function DevicesLoading() {
    return (
        <div className="space-y-6">
            <PageHeaderSkeleton subtitle={true} />
            <CardGridSkeleton count={6} />
        </div>
    );
}
