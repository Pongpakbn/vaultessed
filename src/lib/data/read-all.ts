/** Read every page, including when the API's configured cap is below our page size.
 * A failed page rejects the whole read so no partial report is presented as complete. */
export async function readAllRows<T>(fetchPage: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>): Promise<T[]> {
  const rows: T[] = [];
  const ids = new Set<string>();
  for (;;) {
    const { data, error } = await fetchPage(rows.length, rows.length + 499);
    if (error) throw error;
    if (!data?.length) return rows;
    for (const row of data) {
      const id = (row as { id?: string }).id;
      if (id && ids.has(id)) throw new Error("ข้อมูลเปลี่ยนระหว่างโหลด กรุณาลองใหม่");
      if (id) ids.add(id);
    }
    rows.push(...data as T[]);
  }
}
