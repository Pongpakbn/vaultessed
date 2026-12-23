export const PIN_LENGTH = 8;

export type PinDigits = readonly string[];

export const emptyPin = (): string[] => Array.from({ length: PIN_LENGTH }, () => "");

/** Sets (or clears, for a non-digit/empty value) box `index`; reports the box to focus next. */
export function applyPinDigit(digits: PinDigits, index: number, value: string): { digits: string[]; focus: number } {
  const next = [...digits];
  const digit = value.replace(/\D/g, "").slice(-1);
  next[index] = digit;
  return { digits: next, focus: digit ? Math.min(index + 1, PIN_LENGTH - 1) : index };
}

/** Fills boxes from `start` with the digits found in pasted text; reports the last filled box. */
export function applyPinPaste(digits: PinDigits, start: number, text: string): { digits: string[]; focus: number } {
  const pasted = text.replace(/\D/g, "").slice(0, PIN_LENGTH - start);
  if (!pasted) return { digits: [...digits], focus: start };
  const next = [...digits];
  for (let i = 0; i < pasted.length; i++) next[start + i] = pasted[i];
  return { digits: next, focus: start + pasted.length - 1 };
}

/** Backspace on an empty box clears the previous one and moves back. */
export function applyPinBackspace(digits: PinDigits, index: number): { digits: string[]; focus: number } {
  if (digits[index]) { const next = [...digits]; next[index] = ""; return { digits: next, focus: index }; }
  const prev = Math.max(index - 1, 0);
  const next = [...digits];
  next[prev] = "";
  return { digits: next, focus: prev };
}

export const joinPinDigits = (digits: PinDigits): string => digits.join("");
export const isPinComplete = (digits: PinDigits): boolean => digits.length === PIN_LENGTH && digits.every(d => /^\d$/.test(d));
