/** A count with its noun: "1 bill", "3 bills". Pass the plural when it is not just an added "s" ("entry", "entries"). */
export const plural = (count: number, one: string, many = `${one}s`): string => `${count} ${count === 1 ? one : many}`;
