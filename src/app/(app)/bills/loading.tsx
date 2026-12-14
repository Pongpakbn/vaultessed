import { PageSkeleton } from "@/components/skeletons/page-skeleton";

// Shown while this page streams in: the real heading, with a skeleton shaped like the page.
export default function Loading() {
  return <PageSkeleton layout="table" title="บิล" description="บิลประจำและแผนผ่อน เรียงจากที่ต้องจ่ายก่อน" />;
}
