import { PageSkeleton } from "@/components/skeletons/page-skeleton";

// Shown while this page streams in: the real heading, with a skeleton shaped like the page.
export default function Loading() {
  return <PageSkeleton layout="form" title="ตรวจรายการเทียบยอดเงินจริง" description="แสดงเฉพาะรายการที่ยังไม่ทราบว่าเกิดก่อนหรือหลังเวลาที่ตรวจยอด" />;
}
