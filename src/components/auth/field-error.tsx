/** The message under a field that failed the form's own check. */
export function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} role="alert" className="text-xs text-feedback-danger-foreground">
      {message}
    </p>
  ) : null;
}
