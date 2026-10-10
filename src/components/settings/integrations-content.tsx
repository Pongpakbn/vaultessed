"use client";

// Integrations page content — Discord account linking UI with every
// state the spec asks for: connection status, link/unlink actions,
// loading states on the buttons, and success/error banners (including
// the ?discord= result flags produced by the OAuth callback route).

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Bot, Check, Link2, Link2Off, MessageCircle, TriangleAlert } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { DiscordConnectionStatus } from "@/lib/data/discord-connection";
import type { LineLinkStatus } from "@/lib/data/line-link";

// ---------- Callback result banners ----------

type BannerKind = "success" | "error" | "info";
type Banner = { kind: BannerKind; text: string };

/** Flags set by /api/integrations/discord/callback, in Thai. */
const CALLBACK_BANNERS: Record<string, Banner> = {
  linked: { kind: "success", text: "เชื่อมต่อ Discord สำเร็จแล้ว" },
  cancelled: {
    kind: "info",
    text: "ยกเลิกการเชื่อมต่อก่อนเสร็จสิ้น (ปิดหน้ายินยอมของ Discord)",
  },
  invalid: {
    kind: "error",
    text: "ลิงก์ยืนยันไม่ถูกต้องหรือหมดอายุ กรุณาเริ่มเชื่อมต่อใหม่",
  },
  state_mismatch: {
    kind: "error",
    text: "ตรวจสอบความปลอดภัยไม่ผ่าน (state ไม่ตรงกัน) กรุณาเริ่มเชื่อมต่อใหม่",
  },
  not_configured: {
    kind: "error",
    text:
      "เซิร์ฟเวอร์ยังไม่ได้ตั้งค่า Discord OAuth — " +
      "กรอก DISCORD_CLIENT_ID / DISCORD_CLIENT_SECRET / DISCORD_REDIRECT_URI ใน .env.local แล้วรีสตาร์ท",
  },
  already_used: {
    kind: "error",
    text: "Discord บัญชีนี้ถูกเชื่อมต่อกับบัญชีอื่นอยู่",
  },
  error: { kind: "error", text: "เชื่อมต่อไม่สำเร็จ โปรดลองอีกครั้ง" },
};

function BannerView({ banner }: { banner: Banner }) {
  if (banner.kind === "success") {
    return (
      <div
        role="status"
        className="flex items-center gap-2 rounded-lg border border-success/30 bg-success/10 p-3 text-sm text-success-strong"
      >
        <Check className="size-4 shrink-0" />
        {banner.text}
      </div>
    );
  }
  if (banner.kind === "info") {
    return (
      <div
        role="status"
        className="rounded-lg border bg-muted p-3 text-sm text-muted-foreground"
      >
        {banner.text}
      </div>
    );
  }
  return (
    <div
      role="alert"
      className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
    >
      <TriangleAlert className="size-4 shrink-0" />
      {banner.text}
    </div>
  );
}

// ---------- Content ----------

export function IntegrationsContent({
  signedIn,
  initialStatus,
  initialLineStatus,
  initialError,
}: {
  signedIn: boolean;
  initialStatus: DiscordConnectionStatus;
  initialLineStatus: LineLinkStatus;
  initialError: string | null;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackFlag = searchParams.get("discord");
  const callbackBanner = callbackFlag
    ? (CALLBACK_BANNERS[callbackFlag] ?? CALLBACK_BANNERS.error)
    : null;

  const [status, setStatus] = useState(initialStatus);
  const [unlinking, setUnlinking] = useState(false);
  const [localBanner, setLocalBanner] = useState<Banner | null>(
    initialError ? { kind: "error", text: initialError } : null
  );
  const [lineStatus, setLineStatus] = useState(initialLineStatus);
  const [unlinkingLine, setUnlinkingLine] = useState(false);
  const [pairing, setPairing] = useState(false);
  const [pairingCode, setPairingCode] = useState<string | null>(null);

  // The OAuth callback banner wins until the user acts again; after an
  // action the local banner reflects that action's result.
  const banner = callbackBanner ?? localBanner;

  async function unlink() {
    if (unlinking) return;
    setUnlinking(true);
    setLocalBanner(null);
    try {
      const response = await fetch("/api/integrations/discord/unlink", {
        method: "POST",
      });
      const data = (await response.json().catch(() => null)) as
        | {
            ok?: boolean;
            status?: DiscordConnectionStatus;
            message?: string;
          }
        | null;

      if (response.ok && data?.ok && data.status) {
        setStatus(data.status);
        setLocalBanner({ kind: "success", text: "ยกเลิกการเชื่อมต่อ Discord แล้ว" });
        // Drop any ?discord= flag left over from the OAuth flow.
        if (callbackFlag) router.replace("/settings/integrations");
      } else {
        setLocalBanner({
          kind: "error",
          text: data?.message ?? "ยกเลิกการเชื่อมต่อไม่สำเร็จ โปรดลองอีกครั้ง",
        });
      }
    } catch {
      setLocalBanner({
        kind: "error",
        text: "เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่",
      });
    } finally {
      setUnlinking(false);
    }
  }

  async function unlinkLine() {
    if (unlinkingLine) return;
    setUnlinkingLine(true);
    setLocalBanner(null);
    try {
      const response = await fetch("/api/integrations/line/unlink", {
        method: "POST",
      });
      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; status?: LineLinkStatus; message?: string }
        | null;
      if (response.ok && data?.ok && data.status) {
        setLineStatus(data.status);
        setPairingCode(null);
        setLocalBanner({ kind: "success", text: "ยกเลิกการเชื่อมต่อ LINE แล้ว" });
      } else {
        setLocalBanner({
          kind: "error",
          text: data?.message ?? "ยกเลิกการเชื่อมต่อ LINE ไม่สำเร็จ โปรดลองอีกครั้ง",
        });
      }
    } catch {
      setLocalBanner({
        kind: "error",
        text: "เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่",
      });
    } finally {
      setUnlinkingLine(false);
    }
  }

  async function requestPairingCode() {
    if (pairing) return;
    setPairing(true);
    setLocalBanner(null);
    try {
      const response = await fetch("/api/integrations/line/code", {
        method: "POST",
      });
      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; code?: string }
        | null;
      if (response.ok && data?.ok && data.code) {
        setPairingCode(data.code);
      } else {
        setLocalBanner({
          kind: "error",
          text: "สร้างรหัสเชื่อมต่อไม่สำเร็จ โปรดลองอีกครั้ง",
        });
      }
    } catch {
      setLocalBanner({
        kind: "error",
        text: "เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่",
      });
    } finally {
      setPairing(false);
    }
  }

  return (
    <>
      <PageHeader
        title="การเชื่อมต่อ"
        description="เชื่อมบัญชีภายนอกกับแดชบอร์ดของคุณ"
      />

      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-6 lg:grid-cols-2">
        {banner ? (
          <div className="lg:col-span-2">
            <BannerView banner={banner} />
          </div>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MessageCircle className="size-5" />
              LINE
            </CardTitle>
            <CardDescription>
              เชื่อมบัญชี LINE เพื่อบันทึกรายการและรับการแจ้งเตือนจากแชท —
              หนึ่ง LINE เชื่อมได้กับหนึ่งบัญชีเท่านั้น
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!signedIn ? (
              <p className="text-sm text-muted-foreground">
                กรุณาเข้าสู่ระบบก่อนเชื่อมต่อบัญชี
              </p>
            ) : (
              <>
                <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">สถานะการเชื่อมต่อ</p>
                    {lineStatus.linked ? (
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        LINE ID: {lineStatus.lineUserId}
                      </p>
                    ) : (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        ยังไม่ได้เชื่อมต่อ — บันทึกผ่านแชทและการแจ้งเตือนยังใช้งานไม่ได้
                      </p>
                    )}
                  </div>
                  {lineStatus.linked ? (
                    <StatusBadge tone="success">เชื่อมต่อแล้ว</StatusBadge>
                  ) : (
                    <StatusBadge tone="neutral">ยังไม่เชื่อมต่อ</StatusBadge>
                  )}
                </div>

                {!lineStatus.linked ? (
                  pairingCode ? (
                    <div className="space-y-3 rounded-lg border border-primary/30 bg-primary/5 p-4">
                      <p className="text-sm">
                        ส่งข้อความนี้ไปยังบัญชี Official Account ใน LINE:
                      </p>
                      <p className="text-center font-mono text-h2 tracking-[0.3em]">
                        /link {pairingCode}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        รหัสหมดอายุใน 10 นาที · ส่งจาก LINE ที่ต้องการเชื่อมเท่านั้น ·
                        ลองใหม่ได้เสมอ
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={requestPairingCode}
                        disabled={pairing}
                      >
                        {pairing ? "กำลังสร้าง…" : "สร้างรหัสใหม่"}
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-sm text-muted-foreground">
                        กดรับรหัส 6 หลัก แล้วส่งรหัสนั้นจาก LINE ของคุณ —
                        ใช้ได้ทั้งบันทึกข้อความ สลิป และรับการแจ้งเตือน
                      </p>
                      <Button onClick={requestPairingCode} disabled={pairing}>
                        <Link2 className="size-4" />
                        {pairing ? "กำลังสร้างรหัส…" : "รับรหัสเชื่อมต่อ LINE"}
                      </Button>
                    </div>
                  )
                ) : (
                  <div className="space-y-3">
                    <p className="text-sm text-muted-foreground">
                      ยกเลิกแล้ว LINE นี้จะบันทึกรายการและรับการแจ้งเตือนไม่ได้
                      จนกว่าจะเชื่อมใหม่ด้วยรหัส · ข้อมูลที่บันทึกไว้ยังอยู่ครบ
                    </p>
                    <Button
                      variant="destructive"
                      onClick={unlinkLine}
                      disabled={unlinkingLine}
                    >
                      <Link2Off className="size-4" />
                      {unlinkingLine ? "กำลังยกเลิก…" : "ยกเลิกการเชื่อมต่อ LINE"}
                    </Button>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bot className="size-5" />
              Discord
            </CardTitle>
            <CardDescription>
              เชื่อมบัญชี Discord เพื่อใช้คำสั่ง /expense ของบอท —
              ขอสิทธิ์เฉพาะการระบุตัวตน (identify) และหนึ่ง Discord
              เชื่อมได้กับหนึ่งบัญชีเท่านั้น
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!signedIn ? (
              <p className="text-sm text-muted-foreground">
                กรุณาเข้าสู่ระบบก่อนเชื่อมต่อบัญชี
              </p>
            ) : (
              <>
                <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">สถานะการเชื่อมต่อ</p>
                    {status.connected ? (
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        Discord ID: {status.discordUserId}
                      </p>
                    ) : (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        ยังไม่ได้เชื่อมต่อ — บอทจะยังตอบว่าไม่พบ account link
                      </p>
                    )}
                  </div>
                  {status.connected ? (
                    <StatusBadge tone="success">เชื่อมต่อแล้ว</StatusBadge>
                  ) : (
                    <StatusBadge tone="neutral">ยังไม่เชื่อมต่อ</StatusBadge>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {status.connected ? (
                    <>
                      {/* Real anchors — the start route must be a full
                          navigation because it redirects off-site to
                          Discord (no client-side soft navigation). */}
                      <a
                        href="/api/integrations/discord/start"
                        className={buttonVariants({ variant: "outline" })}
                      >
                        <Link2 className="size-4" />
                        เปลี่ยนบัญชี Discord
                      </a>
                      <Button
                        variant="destructive"
                        onClick={unlink}
                        disabled={unlinking}
                      >
                        <Link2Off className="size-4" />
                        {unlinking ? "กำลังยกเลิก…" : "ยกเลิกการเชื่อมต่อ"}
                      </Button>
                    </>
                  ) : (
                    <a
                      href="/api/integrations/discord/start"
                      className={buttonVariants()}
                    >
                      <Link2 className="size-4" />
                      เชื่อมต่อ Discord
                    </a>
                  )}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
