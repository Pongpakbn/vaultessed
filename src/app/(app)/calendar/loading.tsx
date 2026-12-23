import { PageSkeleton } from "@/components/skeletons/page-skeleton";

// Shown while this page streams in: the real heading, with a skeleton shaped like the page.
export default function Loading() {
  return <PageSkeleton layout="list" title="Transactions" description="See income, expenses and bills due for each day of the month, from the statements you imported" />;
}
