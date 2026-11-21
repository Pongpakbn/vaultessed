import { PageSkeleton } from "@/components/skeletons/page-skeleton";

// Shown while this page streams in: the real heading, with a skeleton shaped like the page.
export default function Loading() {
  return <PageSkeleton layout="form" title="บัญชีและเงินโอน" description="บัญชีทั้งหมดเป็นของคุณ เงินโอนระหว่างกันจึงไม่ใช่รายรับหรือรายจ่าย" />;
}
