import { PageSkeleton } from "@/components/skeletons/page-skeleton";

// Shown while this page streams in: the real heading, with a skeleton shaped like the page.
export default function Loading() {
  return <PageSkeleton layout="form" title="Check entries against your actual balance" description="Shows only entries where it is unclear if they happened before or after you checked the balance" />;
}
