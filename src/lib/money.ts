/**
 * True when a baht amount has no more than two decimals (whole satang).
 *
 * Why not `Math.round(v * 100) === v * 100`: floating point makes 1.15 * 100 = 114.99999999999999, so that check
 * rejected normal amounts such as 1.15, 2.3 and 19.99. Rounding first and dividing back compares like with like.
 */
export const hasAtMostTwoDecimals = (value: number) => Math.round(value * 100) / 100 === value;
