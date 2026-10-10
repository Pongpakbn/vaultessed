"use client";

// /settings/security: change password (checked against the current
// password on the server) and the delete-account danger zone. Without a
// session (demo mode) the password form stays visible but disabled.

import { useState, useTransition, type FormEvent } from "react";
import { CheckCircle2, TriangleAlert } from "lucide-react";

import { useAuth } from "@/components/providers/auth-provider";
import { useFinance } from "@/components/providers/finance-provider";
import { DeleteAccountSection } from "@/components/settings/delete-account-section";
import { SettingsSection } from "@/components/settings/settings-section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  MIN_PASSWORD_LENGTH,
  validatePasswordChange,
  type PasswordChangeErrors,
  type PasswordChangeInput,
} from "@/lib/auth";
import { changePassword } from "@/lib/auth-actions";

const EMPTY_FORM: PasswordChangeInput = {
  currentPassword: "",
  newPassword: "",
  confirmPassword: "",
};

const FIELDS: {
  name: keyof PasswordChangeInput;
  id: string;
  label: string;
  autoComplete: "current-password" | "new-password";
}[] = [
  { name: "currentPassword", id: "current-password", label: "รหัสผ่านปัจจุบัน", autoComplete: "current-password" },
  { name: "newPassword", id: "new-password", label: "รหัสผ่านใหม่", autoComplete: "new-password" },
  { name: "confirmPassword", id: "confirm-new-password", label: "ยืนยันรหัสผ่านใหม่", autoComplete: "new-password" },
];

export function SecuritySettingsContent() {
  const { ready, user } = useAuth();
  const { profile } = useFinance();

  return (
    <>
      <ChangePasswordSection signedIn={!!user} ready={ready} username={profile.username} />
      {user?.email ? <DeleteAccountSection email={user.email} /> : null}
    </>
  );
}

function ChangePasswordSection({
  signedIn,
  ready,
  username,
}: {
  signedIn: boolean;
  ready: boolean;
  username: string | null;
}) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<PasswordChangeErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [changed, setChanged] = useState(false);
  const [submitting, startSubmit] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || !signedIn) return;
    setFormError(null);
    setChanged(false);

    const errors = validatePasswordChange(form);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    startSubmit(async () => {
      try {
        const result = await changePassword(form);
        if (result.status === "changed") {
          setForm(EMPTY_FORM);
          setFieldErrors({});
          setChanged(true);
        } else if (result.status === "invalid") {
          setFieldErrors(result.fieldErrors);
        } else {
          setFormError(result.message);
        }
      } catch {
        setFormError("เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่");
      }
    });
  }

  return (
    <SettingsSection
      title="เปลี่ยนรหัสผ่าน"
      description={
        ready && !signedIn
          ? "โหมดทดลองยังไม่ได้เข้าสู่ระบบ จึงยังเปลี่ยนรหัสผ่านไม่ได้ เข้าสู่ระบบก่อนแล้วกลับมาที่หน้านี้"
          : `กรอกรหัสผ่านปัจจุบันเพื่อยืนยันตัวตน รหัสผ่านใหม่ต้องยาวอย่างน้อย ${MIN_PASSWORD_LENGTH} ตัวอักษร`
      }
    >
      <form onSubmit={handleSubmit} className="max-w-md space-y-4" noValidate>
        {formError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            <span>{formError}</span>
          </div>
        ) : null}
        {changed ? (
          <p role="status" className="flex items-center gap-1 text-sm text-success-strong">
            <CheckCircle2 className="size-4" />
            เปลี่ยนรหัสผ่านแล้ว
          </p>
        ) : null}

        <fieldset disabled={!signedIn || submitting} className="space-y-4">
          {username ? (
            <input type="text" autoComplete="username" value={username} readOnly hidden />
          ) : null}
          {FIELDS.map(({ name, id, label, autoComplete }) => {
            const error = fieldErrors[name];
            return (
              <div key={name} className="space-y-1.5">
                <Label htmlFor={id}>{label}</Label>
                <Input
                  id={id}
                  type="password"
                  autoComplete={autoComplete}
                  value={form[name]}
                  onChange={(event) => {
                    const value = event.target.value;
                    setForm((current) => ({ ...current, [name]: value }));
                    setChanged(false);
                  }}
                  aria-invalid={!!error}
                  aria-describedby={error ? `${id}-error` : undefined}
                />
                {error ? (
                  <p id={`${id}-error`} className="text-xs text-destructive">
                    {error}
                  </p>
                ) : null}
              </div>
            );
          })}
          <Button type="submit">{submitting ? "กำลังเปลี่ยนรหัสผ่าน…" : "เปลี่ยนรหัสผ่าน"}</Button>
        </fieldset>
      </form>
    </SettingsSection>
  );
}
