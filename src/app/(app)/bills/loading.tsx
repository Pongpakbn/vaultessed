import { PageSkeleton } from "@/components/skeletons/page-skeleton";

// Shown while this page streams in: the real heading, with a skeleton shaped like the page.
export default function Loading() {
  return <PageSkeleton layout="cards" title="บิล" description="บิลประจำและงวดผ่อน เรียงจากที่ต้องจ่ายก่อน" />;
}
