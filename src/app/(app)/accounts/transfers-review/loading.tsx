import { PageSkeleton } from "@/components/skeletons/page-skeleton";

export default function Loading() {
  return <PageSkeleton layout="form" title="Possible transfers" description="Confirm which entries are transfers between your own accounts, so they do not count as income or spending" />;
}
