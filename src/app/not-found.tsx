import Link from "next/link";
import { SearchX } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function NotFound() {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
        <SearchX className="size-10 text-muted-foreground/60" />
        <div>
          <h1 className="text-lg font-semibold">ไม่พบหน้าที่คุณกำลังมองหา</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            หน้านี้อาจถูกย้าย ลบ หรือพิมพ์ที่อยู่ผิดพลาด
          </p>
        </div>
        <Button render={<Link href="/" />}>กลับไปหน้าแดชบอร์ด</Button>
      </CardContent>
    </Card>
  );
}
