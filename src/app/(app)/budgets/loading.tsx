import { PageSkeleton } from "@/components/skeletons/page-skeleton";

// Shown while this page streams in: the real heading, with a skeleton shaped like the page.
export default function Loading() {
  return <PageSkeleton layout="cards" title="งบประมาณ" description="วงเงินต่อเดือนแยกตามหมวด ยอดใช้ไปคำนวณจากรายจ่ายที่ยืนยันแล้ว" />;
}
