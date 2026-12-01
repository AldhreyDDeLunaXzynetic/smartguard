import {
    PageHeaderSkeleton,
    ListSkeleton,
} from "@/components/navigation/route-skeleton";

export default function CommandsLoading() {
    return (
        <div className="space-y-6">
            <PageHeaderSkeleton subtitle={true} />
            <ListSkeleton count={5} />
        </div>
    );
}
