import { PageSkeleton } from "@/components/skeletons/page-skeleton";

// Default fallback for any page without its own loading.tsx, shaped like the home dashboard.
export default function Loading() {
  return <PageSkeleton layout="dashboard" />;
}
