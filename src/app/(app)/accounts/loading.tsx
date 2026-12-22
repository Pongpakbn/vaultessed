import { PageSkeleton } from "@/components/skeletons/page-skeleton";

// Shown while this page streams in: the real heading, with a skeleton shaped like the page.
export default function Loading() {
  return <PageSkeleton layout="form" title="Accounts & transfers" description="All of these accounts are yours, so moving money between them is not income or spending" />;
}
