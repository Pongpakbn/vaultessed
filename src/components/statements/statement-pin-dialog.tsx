"use client";

import { Checkbox } from "@pongpakbn/ui";
import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from "react";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { applyPinBackspace, applyPinDigit, applyPinPaste, emptyPin, isPinComplete, joinPinDigits, PIN_LENGTH } from "./statement-pin";

type Mode = "pin" | "password";

type Props = {
  open: boolean;
  fileName: string;
  reading: boolean;
  /** What the reader is doing right now ("อ่านหน้า 2/5"), shown inside the dialog while reading. */
  progress: string;
  /** Message shown when the last attempt was rejected. */
  error: string;
  /** Bumps each time an attempt is rejected, so the entry is cleared and refocused. */
  failureCount: number;
  onOpenChange: (open: boolean) => void;
  onSubmit: (password: string) => void;
};

export function StatementPinDialog({ open, ...rest }: Props) {
  const [mode, setMode] = useState<Mode>("pin");
  return (
    <Dialog open={open} onOpenChange={next => { if (!rest.reading) rest.onOpenChange(next); }}>
      <DialogContent className="sm:max-w-md" showCloseButton={!rest.reading}>
        {/* Mounted only while open, so the PIN or password never outlives the dialog. */}
        {/* A rejected attempt remounts the form: entry cleared, first box focused. */}
        <PinForm key={rest.failureCount} mode={mode} onModeChange={setMode} {...rest} />
      </DialogContent>
    </Dialog>
  );
}

function PinForm({ mode, onModeChange, fileName, reading, progress, error, onOpenChange, onSubmit }: Omit<Props, "open" | "failureCount"> & { mode: Mode; onModeChange: (mode: Mode) => void }) {
  const [digits, setDigits] = useState<string[]>(emptyPin);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const passwordRef = useRef<HTMLInputElement>(null);

  const focusEntry = (m: Mode) => requestAnimationFrame(() => (m === "pin" ? boxes.current[0] : passwordRef.current)?.focus());
  useEffect(() => { focusEntry(mode); }, [mode]);
  const canSubmit = mode === "pin" ? isPinComplete(digits) : password.length > 0;
  const move = (next: { digits: string[]; focus: number }) => { setDigits(next.digits); boxes.current[next.focus]?.focus(); };

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>, i: number) {
    if (event.key === "Backspace") { event.preventDefault(); move(applyPinBackspace(digits, i)); }
    else if (event.key === "ArrowLeft") { event.preventDefault(); boxes.current[Math.max(i - 1, 0)]?.focus(); }
    else if (event.key === "ArrowRight") { event.preventDefault(); boxes.current[Math.min(i + 1, PIN_LENGTH - 1)]?.focus(); }
  }
  function onPaste(event: ClipboardEvent<HTMLInputElement>, i: number) {
    event.preventDefault();
    move(applyPinPaste(digits, i, event.clipboardData.getData("text")));
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reading || !canSubmit) return;
    onSubmit(mode === "pin" ? joinPinDigits(digits) : password);
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <DialogHeader>
        <DialogTitle>ใส่รหัสเปิดไฟล์ Statement</DialogTitle>
        <DialogDescription>
          <span className="block truncate">{fileName}</span>
          <span className="block">ไฟล์นี้ต้องใช้รหัสเปิด รหัสเปิด PDF ของ SCB EASY มักเป็นวันเดือนปีเกิด 8 หลัก (DDMMYYYY)</span>
        </DialogDescription>
      </DialogHeader>
      <SegmentedControl<Mode> label="ประเภทรหัส" disabled={reading} value={mode} onChange={onModeChange} options={[["pin", "รหัส PIN 8 หลัก"], ["password", "รหัสผ่านทั่วไป"]]} />
      {mode === "pin" ? (
        <div className="grid grid-cols-8 gap-1.5 sm:gap-2">
          {digits.map((digit, i) => (
            <input
              key={i}
              ref={el => { boxes.current[i] = el; }}
              aria-label={`รหัสหลักที่ ${i + 1} จาก 8`}
              inputMode="numeric"
              maxLength={1}
              autoComplete="off"
              type={showPassword ? "text" : "password"}
              value={digit}
              disabled={reading}
              aria-invalid={!!error}
              onChange={e => { if (e.target.value) move(applyPinDigit(digits, i, e.target.value)); }}
              onKeyDown={e => onKeyDown(e, i)}
              onPaste={e => onPaste(e, i)}
              onFocus={e => e.currentTarget.select()}
              className="h-11 w-full rounded-control-md border border-control-border bg-control-background text-center font-mono text-heading-sm tabular-nums text-text-primary focus:border-control-border-focus wds-focus-ring"
            />
          ))}
        </div>
      ) : (
        <div className="space-y-1.5">
          <Label htmlFor="statement-password">รหัสผ่าน</Label>
          <Input ref={passwordRef} id="statement-password" type={showPassword ? "text" : "password"} autoComplete="off" spellCheck={false} value={password} onChange={e => setPassword(e.target.value)} disabled={reading} aria-invalid={!!error} />
        </div>
      )}
      <Checkbox className="min-h-11" label="แสดงรหัส" checked={showPassword} onCheckedChange={value => setShowPassword(value === true)} disabled={reading} />
      {reading ? <p role="status" className="rounded-container-sm bg-background-subtle p-3 text-sm text-text-secondary">{progress || "กำลังอ่านไฟล์…"}</p> : null}
      {error ? <p role="alert" className="rounded-container-sm bg-feedback-danger-background p-3 text-sm text-feedback-danger-foreground">{error}</p> : null}
      <DialogFooter>
        <Button type="button" variant="ghost" disabled={reading} onClick={() => onOpenChange(false)}>ยกเลิก</Button>
        <Button type="submit" disabled={reading || !canSubmit}>{reading ? "กำลังอ่าน…" : "ยืนยันและอ่านไฟล์"}</Button>
      </DialogFooter>
    </form>
  );
}
