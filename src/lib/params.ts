/**
 * Rails 形式のフォーム名 (`order[page_number]`, `quantities[3]`, `inventory_checks[1][stock_count]`) を
 * 平たいエントリから読み出す。
 */
export type FlatParams = Array<[string, string]>;

export async function formParams(request: Request): Promise<FlatParams> {
  const contentType = request.headers.get("content-type") ?? "";
  if (
    !contentType.includes("application/x-www-form-urlencoded")
    && !contentType.includes("multipart/form-data")
  ) {
    return [];
  }
  const form = await request.formData();
  const entries: FlatParams = [];
  form.forEach((value, key) => {
    if (typeof value === "string") entries.push([key, value]);
  });
  return entries;
}

export function queryParams(url: string): FlatParams {
  return [...new URL(url).searchParams.entries()];
}

/** `prefix[key]` の値を key ごとに返す (後勝ち) */
export function nested(params: FlatParams, prefix: string): Map<string, string> {
  const result = new Map<string, string>();
  const head = `${prefix}[`;
  for (const [key, value] of params) {
    if (!key.startsWith(head) || !key.endsWith("]")) continue;
    const inner = key.slice(head.length, -1);
    if (inner.includes("[") || inner.includes("]")) continue;
    result.set(inner, value);
  }
  return result;
}

/** `prefix[a][b]` の値を a → b → value で返す */
export function nested2(params: FlatParams, prefix: string): Map<string, Map<string, string>> {
  const result = new Map<string, Map<string, string>>();
  const pattern = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\[([^\\[\\]]*)\\]\\[([^\\[\\]]*)\\]$`);
  for (const [key, value] of params) {
    const match = key.match(pattern);
    if (!match) continue;
    const [, outer, inner] = match;
    if (!result.has(outer)) result.set(outer, new Map());
    result.get(outer)!.set(inner, value);
  }
  return result;
}

export function hasKeyWithPrefix(params: FlatParams, prefix: string): boolean {
  return params.some(([key]) => key.startsWith(`${prefix}[`));
}

export function first(params: FlatParams, name: string): string | undefined {
  return params.find(([key]) => key === name)?.[1];
}

export function all(params: FlatParams, name: string): string[] {
  return params.filter(([key]) => key === name).map(([, value]) => value);
}
