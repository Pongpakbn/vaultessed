import { PageSkeleton } from "@/components/skeletons/page-skeleton";

// Shown while this page streams in: the real heading, with a skeleton shaped like the page.
export default function Loading() {
  return <PageSkeleton layout="list" title="รายการ" description="ดูรายรับ รายจ่าย และบิลครบกำหนดของแต่ละวันในเดือน จากรายการที่นำเข้าจาก Statement" />;
}
