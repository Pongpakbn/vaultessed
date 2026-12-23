/** One filter in effect, shown by the list toolbar as a removable chip. */
export type ActiveFilterChip = {
  key: string;
  /** Short text such as "Category: Food". */
  label: string;
  onRemove: () => void;
};
