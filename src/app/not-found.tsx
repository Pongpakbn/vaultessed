import { SearchIcon } from "@pongpakbn/icons";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function NotFound() {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
        <SearchIcon className="size-10 text-text-secondary/60" />
        <div>
          <h1 className="text-heading-sm">ไม่พบหน้าที่คุณกำลังมองหา</h1>
          <p className="mt-1 text-sm text-text-secondary">
            หน้านี้อาจถูกย้าย ลบ หรือพิมพ์ที่อยู่ผิดพลาด
          </p>
        </div>
        <Button render={<Link href="/" />}>กลับไปหน้าแดชบอร์ด</Button>
      </CardContent>
    </Card>
  );
}
