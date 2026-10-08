import { formatCurrency, spokenAmount, type AmountSign } from "@/lib/format";

/** "−฿120.00" on screen, "ลบ 120 บาท" to a screen reader. */
export function SignedAmount({
  sign,
  amount,
}: {
  sign: AmountSign;
  amount: number;
}) {
  return (
    <>
      <span aria-hidden="true">
        {sign}
        {formatCurrency(amount)}
      </span>
      <span className="sr-only">{spokenAmount(sign, amount)}</span>
    </>
  );
}
