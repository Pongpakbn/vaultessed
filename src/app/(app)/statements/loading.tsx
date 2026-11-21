import { PageSkeleton } from "@/components/skeletons/page-skeleton";

// Shown while this page streams in: the real heading, with a skeleton shaped like the page.
export default function Loading() {
  return <PageSkeleton layout="form" title="นำเข้า Statement" description="อ่านรายการจาก PDF ของ SCB EASY แล้วเลือกบันทึกเฉพาะที่ต้องการ" />;
}
