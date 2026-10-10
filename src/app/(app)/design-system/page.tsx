import type { Metadata } from "next";
import { Plus } from "lucide-react";

import { BudgetProgress } from "@/components/budgets/budget-progress";
import {
  ALIASES,
  BUTTON_SIZES,
  BUTTON_VARIANTS,
  ICON_BUTTON_SIZES,
  RADII,
  RAMPS,
  SHADOWS,
  SPACING_STEPS,
  TYPE_SCALE,
} from "@/components/design-system/registry";
import { TokenValue } from "@/components/design-system/token-value";
import { PageHeader } from "@/components/layout/page-header";
import { ThemeSection } from "@/components/settings/theme-section";
import { SignedAmount } from "@/components/shared/signed-amount";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { CATEGORIES } from "@/lib/constants";

export const metadata: Metadata = {
  title: "Design System",
};

const SAMPLE = "สรุปเดือนนี้ Monthly summary ฿12,450";

function Section({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-4">
      <div>
        <p className="text-overline text-muted-foreground uppercase">{eyebrow}</p>
        <h2 className="text-h5">{title}</h2>
      </div>
      {children}
    </section>
  );
}

function Swatch({ name, label }: { name: string; label: string }) {
  return (
    <div className="min-w-0 space-y-1.5">
      <div
        className="h-12 rounded-lg ring-1 ring-border ring-inset"
        style={{ background: `var(${name})` }}
      />
      <p className="truncate text-label-sm">{label}</p>
      <p className="text-body-xs text-muted-foreground">
        <TokenValue name={name} />
      </p>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2 sm:grid-cols-[8rem_1fr] sm:items-center">
      <p className="text-label-sm text-muted-foreground">{label}</p>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

export default function DesignSystemPage() {
  return (
    <div className="space-y-10">
      <PageHeader
        title="Design System"
        description="สี ตัวอักษร ระยะ และคอมโพเนนต์ของแดชบอร์ด ค่าทุกตัวอ่านจาก token จริง"
      />

      <Card>
        <CardContent>
          <ThemeSection />
        </CardContent>
      </Card>

      <Section eyebrow="Color" title="สี">
        <Card>
          <CardContent className="space-y-6">
            {RAMPS.map((ramp) => (
              <div key={ramp.name} className="space-y-2">
                <p className="text-label-md">
                  {ramp.name}{" "}
                  <span className="text-body-sm font-normal text-muted-foreground">
                    {ramp.role}
                  </span>
                </p>
                <div className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-2">
                  {ramp.steps.map((step) => (
                    <Swatch
                      key={step}
                      name={`--${ramp.name}-${step}`}
                      label={String(step)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Semantic aliases</CardTitle>
            <CardDescription>
              --role-tone-strength-state ชี้ไปที่ขั้นของ ramp ด้านบน
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {Object.entries(ALIASES).map(([group, names]) => (
              <div key={group} className="space-y-2">
                <p className="text-label-md">{group}</p>
                <ul className="grid gap-x-6 gap-y-2 md:grid-cols-2">
                  {names.map((name) => (
                    <li key={name} className="flex items-center gap-3">
                      <span
                        className="size-8 shrink-0 rounded-md ring-1 ring-border ring-inset"
                        style={{ background: `var(${name})` }}
                      />
                      <span className="min-w-0 flex-1 truncate font-mono text-body-xs">
                        {name}
                      </span>
                      <span className="text-body-xs text-muted-foreground">
                        <TokenValue name={name} />
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </CardContent>
        </Card>
      </Section>

      <Section eyebrow="Typography" title="ตัวอักษร">
        <Card>
          <CardContent className="divide-y divide-border">
            {TYPE_SCALE.map((type) => (
              <div
                key={type.token}
                className="grid gap-2 py-4 first:pt-0 last:pb-0 md:grid-cols-[12rem_1fr] md:items-baseline"
              >
                <div>
                  <p className="text-label-sm">{type.token}</p>
                  <p className="text-body-xs text-muted-foreground">
                    <TokenValue name={`--text-${type.token}`} /> · {type.use}
                  </p>
                </div>
                <p className={`min-w-0 break-words ${type.className}`}>{SAMPLE}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </Section>

      <Section eyebrow="Spacing · Radius · Elevation" title="ระยะ ขอบมน และเงา">
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Spacing</CardTitle>
              <CardDescription>สเกล 4px ผ่าน utility ของ Tailwind</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {SPACING_STEPS.map((step) => (
                <div key={step} className="flex items-center gap-3">
                  <span className="w-16 shrink-0 text-body-xs text-muted-foreground tabular-nums">
                    {step} · {step * 4}px
                  </span>
                  <span
                    className="h-3 rounded-xs bg-primary"
                    style={{ width: `calc(var(--spacing) * ${step})` }}
                  />
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Radius</CardTitle>
              <CardDescription>ปุ่มและป้ายเป็นทรงแคปซูล การ์ด 16px ช่องกรอก 12px</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-4">
              {RADII.map((radius) => (
                <div key={radius.token} className="space-y-1.5">
                  <div
                    className={`h-14 bg-primary-soft ring-1 ring-primary/30 ring-inset ${radius.className}`}
                  />
                  <p className="text-label-sm">
                    {radius.token}{" "}
                    <span className="text-body-xs font-normal text-muted-foreground">
                      {radius.token === "full" ? (
                        "pill"
                      ) : (
                        <TokenValue name={`--radius-${radius.token}`} />
                      )}
                    </span>
                  </p>
                  <p className="text-body-xs text-muted-foreground">{radius.use}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6">
          {SHADOWS.map((shadow) => (
            <div
              key={shadow.token}
              className={`flex h-24 flex-col justify-end rounded-xl bg-card p-3 ${shadow.className}`}
            >
              <p className="text-label-sm">shadow-{shadow.token}</p>
              {"use" in shadow ? (
                <p className="text-body-xs text-muted-foreground">{shadow.use}</p>
              ) : null}
            </div>
          ))}
        </div>
      </Section>

      <Section eyebrow="Components" title="คอมโพเนนต์">
        <Card>
          <CardHeader>
            <CardTitle>Button</CardTitle>
            <CardDescription>
              hover เข้มขึ้นหนึ่งขั้น กดเข้มขึ้นอีกขั้น โฟกัสเป็นวงสีแบรนด์
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {BUTTON_VARIANTS.map((variant) => (
              <Row key={variant} label={variant}>
                {BUTTON_SIZES.map((size) => (
                  <Button key={size} variant={variant} size={size}>
                    เพิ่มรายจ่าย
                  </Button>
                ))}
                <Button variant={variant} disabled>
                  ปิดใช้งาน
                </Button>
              </Row>
            ))}
            <Row label="icon">
              {ICON_BUTTON_SIZES.map((size) => (
                <Button key={size} size={size} aria-label={`เพิ่ม (${size})`}>
                  <Plus />
                </Button>
              ))}
              <Button size="icon" variant="outline" aria-label="เพิ่ม (outline)">
                <Plus />
              </Button>
              <Button size="icon" aria-label="เพิ่ม (ปิดใช้งาน)" disabled>
                <Plus />
              </Button>
            </Row>
          </CardContent>
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Badge</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Row label="variants">
                <Badge>ใหม่</Badge>
                <Badge variant="secondary">เงินสด</Badge>
                <Badge variant="outline">กำลังโหลด…</Badge>
                <Badge variant="destructive">ผิดพลาด</Badge>
              </Row>
              <Row label="status soft">
                <StatusBadge tone="success">อยู่ในงบ</StatusBadge>
                <StatusBadge tone="warning">ใกล้เกินงบ</StatusBadge>
                <StatusBadge tone="danger">เกินงบ</StatusBadge>
                <StatusBadge tone="info">แจ้งเพื่อทราบ</StatusBadge>
                <StatusBadge tone="neutral">ยกเลิก</StatusBadge>
              </Row>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Switch · Progress</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Row label="switch">
                <Switch defaultChecked aria-label="เปิด" />
                <Switch aria-label="ปิด" />
                <Switch size="sm" defaultChecked aria-label="เปิด (เล็ก)" />
                <Switch defaultChecked disabled aria-label="เปิด (ปิดใช้งาน)" />
                <Switch disabled aria-label="ปิด (ปิดใช้งาน)" />
              </Row>
              <Progress value={60} aria-label="ตัวอย่างความคืบหน้า 60 เปอร์เซ็นต์" />
              <BudgetProgress percent={45} status="ok" />
              <BudgetProgress percent={85} status="warning" />
              <BudgetProgress percent={112} status="over" />
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Form controls</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="ds-input">ไปยัง</Label>
                <Input id="ds-input" placeholder="เช่น ข้าวมันไก่" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ds-input-disabled">ปิดใช้งาน</Label>
                <Input id="ds-input-disabled" defaultValue="แก้ไขไม่ได้" disabled />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ds-select">หมวดหมู่</Label>
                <Select
                  defaultValue={CATEGORIES[0]}
                  items={CATEGORIES.map((c) => ({ value: c, label: c }))}
                >
                  <SelectTrigger id="ds-select" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ds-textarea">บันทึก</Label>
                <Textarea id="ds-textarea" placeholder="รายละเอียดเพิ่มเติม" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>สรุปเดือนนี้</CardTitle>
              <CardDescription>Card พร้อมยอดเงินแบบมีเครื่องหมาย</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-body-sm text-muted-foreground">เงินเดือน</span>
                <span className="text-label-md tabular-nums text-success-strong">
                  <SignedAmount sign="+" amount={32000} />
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-body-sm text-muted-foreground">อาหาร</span>
                <span className="text-label-md tabular-nums text-danger-strong">
                  <SignedAmount sign="−" amount={12450} />
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-body-sm text-muted-foreground">ยอดยกมา</span>
                <span className="text-label-md tabular-nums">
                  <SignedAmount sign="" amount={4800} />
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </Section>
    </div>
  );
}
