import { escapeLike, nowIso } from "../lib/format";

export type FellowshipOption = {
  id: number;
  code: string;
  name: string;
};

export type FellowshipRow = FellowshipOption & {
  old_code: string | null;
  enabled: number;
};

/** Rails Fellowship#short_name */
export function shortName(name: string): string {
  return name.replace(/(準総壇|準公壇|伝道会|公壇|総壇)$/, "");
}

/** Rails Fellowship.search_by_query (code/old_code は数字の前方一致、name は部分一致) */
export async function searchFellowships(db: D1Database, query: string, limit = 20): Promise<FellowshipOption[]> {
  const normalizedQuery = query.trim();
  const digits = normalizedQuery.replace(/\D/g, "");
  const conditions: string[] = [];
  const binds: string[] = [];

  if (digits.length >= 2) {
    conditions.push("code LIKE ? ESCAPE '\\' OR old_code LIKE ? ESCAPE '\\'");
    binds.push(`${escapeLike(digits)}%`, `${escapeLike(digits)}%`);
  }
  if (normalizedQuery.length >= 2) {
    conditions.push("name LIKE ? ESCAPE '\\'");
    binds.push(`%${escapeLike(normalizedQuery)}%`);
  }
  if (conditions.length === 0) return [];

  const { results } = await db.prepare(
    `SELECT id, code, name FROM fellowships WHERE ${conditions.join(" OR ")} ORDER BY code, name LIMIT ?`,
  ).bind(...binds, limit).all<FellowshipOption>();
  return results;
}

/** Rails Fellowship.resolve_query: 完全一致、なければ候補が1件だけのとき */
export async function resolveFellowshipQuery(db: D1Database, query: string): Promise<FellowshipOption | null> {
  const normalizedQuery = query.trim();
  if (!normalizedQuery) return null;

  for (const column of ["code", "old_code", "name"]) {
    const exact = await db.prepare(`SELECT id, code, name FROM fellowships WHERE ${column} = ? ORDER BY id LIMIT 1`)
      .bind(normalizedQuery)
      .first<FellowshipOption>();
    if (exact) return exact;
  }

  const matches = await searchFellowships(db, normalizedQuery, 2);
  return matches.length === 1 ? matches[0] : null;
}

export async function findFellowship(db: D1Database, id: number): Promise<FellowshipOption | null> {
  return db.prepare("SELECT id, code, name FROM fellowships WHERE id = ? LIMIT 1").bind(id).first<FellowshipOption>();
}

type MastersFellowshipRow = {
  id: number;
  code: string;
  old_code?: string | null;
  name: string;
};

type MastersFellowshipsResponse = {
  data: MastersFellowshipRow[];
  updated_at?: string;
};

/** Rails MasterSync.run。osystem-masters の伝道会を upsert し、enabled は触らない */
export async function syncFellowshipsFromMasters(
  db: D1Database,
  mastersUrl: string | undefined,
): Promise<{ count: number; masterUpdatedAt?: string }> {
  const baseUrl = (mastersUrl?.trim() || "https://osystem-masters.kusanaginoturugi.workers.dev").replace(/\/+$/, "");
  const response = await fetch(`${baseUrl}/api/fellowships`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`masters /api/fellowships returned ${response.status}`);

  const body = await response.json<MastersFellowshipsResponse>();
  if (!Array.isArray(body.data)) throw new Error("masters /api/fellowships returned invalid data");

  const now = nowIso();
  const statements = body.data.map((row) => {
    if (!Number.isInteger(row.id) || !row.code || !row.name) {
      throw new Error("masters fellowship row is missing id/code/name");
    }
    return db.prepare(
      `INSERT INTO fellowships (id, code, old_code, name, enabled, created_at, updated_at)
       VALUES (?, ?, ?, ?, 0, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         code = excluded.code,
         old_code = excluded.old_code,
         name = excluded.name,
         updated_at = excluded.updated_at`,
    ).bind(row.id, row.code.trim(), row.old_code?.trim() || null, row.name.trim(), now, now);
  });

  if (statements.length > 0) await db.batch(statements);
  return { count: body.data.length, masterUpdatedAt: body.updated_at };
}
