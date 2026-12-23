import { PageSkeleton } from "@/components/skeletons/page-skeleton";

// Shown while this page streams in: the real heading, with a skeleton shaped like the page.
export default function Loading() {
  return <PageSkeleton layout="form" title="Import statement" description="Reads the entries in an SCB EASY PDF, then saves only the ones you choose" />;
}
