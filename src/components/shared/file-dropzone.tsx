"use client";

import { CheckCircleIcon, UploadIcon } from "@pongpakbn/icons";
import { useState } from "react";

import { cn } from "@/lib/utils";

function formatSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/**
 * Thai file picker: a drop area that is also a click target, instead of the browser's own
 * "Choose File / No file chosen" input. The real <input type="file"> stays in the DOM
 * (visually hidden) so labels, keyboard focus and form semantics keep working.
 */
export function FileDropzone({
  id,
  accept,
  file,
  onFile,
  disabled,
  hint,
}: {
  id: string;
  accept: string;
  file: File | null;
  onFile: (file: File | null) => void;
  disabled?: boolean;
  /** One line under the main text, e.g. size limits. */
  hint?: string;
}) {
  const [dragging, setDragging] = useState(false);
  return (
    <label
      htmlFor={id}
      onDragOver={event => { if (disabled) return; event.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={event => {
        event.preventDefault();
        setDragging(false);
        if (disabled) return;
        const dropped = event.dataTransfer.files?.[0];
        if (dropped) onFile(dropped);
      }}
      className={cn(
        "flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-container-sm border border-dashed px-4 py-5 text-center transition-colors focus-within:outline-2 focus-within:outline-focus-ring",
        dragging ? "border-action-primary-default bg-action-primary-subtle" : "border-border-default bg-background-subtle/40 hover:bg-interactive-hover",
        disabled && "cursor-not-allowed opacity-60"
      )}
    >
      <input
        id={id}
        type="file"
        accept={accept}
        disabled={disabled}
        className="sr-only"
        onChange={event => onFile(event.target.files?.[0] ?? null)}
      />
      {file ? (
        <>
          <CheckCircleIcon className="size-6 text-feedback-success-foreground" aria-hidden="true" />
          <span className="max-w-full truncate text-sm font-medium">{file.name}</span>
          <span className="text-xs text-text-secondary">{formatSize(file.size)} · คลิกหรือลากไฟล์ใหม่มาวางเพื่อเปลี่ยน</span>
        </>
      ) : (
        <>
          <UploadIcon className="size-6 text-text-secondary" aria-hidden="true" />
          <span className="text-sm font-medium">ลากไฟล์มาวางที่นี่ หรือคลิกเพื่อเลือกไฟล์</span>
          {hint ? <span className="text-xs text-text-secondary">{hint}</span> : null}
        </>
      )}
    </label>
  );
}
