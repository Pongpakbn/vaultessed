import { PageSkeleton } from "@/components/skeletons/page-skeleton";

export default function Loading() {
  return <PageSkeleton layout="form" title="รายการที่น่าจะเป็นเงินโอน" description="ยืนยันรายการที่เป็นเงินโอนระหว่างบัญชีของคุณ จะได้ไม่นับเป็นรายรับและรายจ่าย" />;
}
