import type { Metadata } from "next";
import { AuthLayout, AuthStatus } from "@pongpakbn/auth";
import { AlertTriangleIcon } from "@pongpakbn/icons";

export const metadata: Metadata = { title: "เข้าสู่ระบบไม่สำเร็จ", robots: { index: false, follow: false } };

const LINK_CLASS = "wds-focus-ring inline-flex h-control-lg items-center justify-center rounded-control-md bg-action-primary-default px-inline-lg text-label-md text-action-primary-foreground";

// Where the auth routes send someone when sign-in could not finish: an expired or reused link, a lost transaction, or
// (reason=unconfigured) a copy of the app that has no sign-in set up, as in local development and the sample mode.
export default async function AuthErrorPage({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const { reason } = await searchParams;
  const unconfigured = reason === "unconfigured";
  return (
    <AuthLayout lang="th">
      <AuthStatus
        icon={<AlertTriangleIcon size="lg" />}
        tone="warning"
        title={unconfigured ? "ยังไม่ได้ตั้งค่าการเข้าสู่ระบบ" : "ลิงก์เข้าสู่ระบบนี้ใช้ไม่ได้แล้ว"}
        body={unconfigured ? "ระบบนี้ยังไม่ได้เชื่อมต่อบริการเข้าสู่ระบบ จึงเข้าสู่ระบบไม่ได้ ใช้โหมดตัวอย่างเพื่อดูการทำงานได้โดยไม่ต้องเข้าสู่ระบบ" : "ลิงก์หมดอายุหรือถูกใช้ไปแล้ว กรุณาเข้าสู่ระบบอีกครั้ง"}
        hint={unconfigured ? "ข้อมูลในโหมดตัวอย่างไม่ถูกบันทึกและหายเมื่อรีโหลดหน้า" : "เปิดลิงก์ในเบราว์เซอร์เดียวกับที่เริ่มเข้าสู่ระบบ"}
        actions={
          // /auth/login is a route handler that redirects off-site, so it needs a full navigation, not <Link>.
          <a className={LINK_CLASS} href={unconfigured ? "/" : "/auth/login"}>
            {unconfigured ? "กลับไปใช้โหมดตัวอย่าง" : "เข้าสู่ระบบอีกครั้ง"}
          </a>
        }
      />
    </AuthLayout>
  );
}
