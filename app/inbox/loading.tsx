import {
    PageHeaderSkeleton,
    ListSkeleton,
} from "@/components/navigation/route-skeleton";

export default function InboxLoading() {
    return (
        <div className="space-y-6">
            <PageHeaderSkeleton subtitle={true} />
            <ListSkeleton count={6} />
        </div>
    );
}
