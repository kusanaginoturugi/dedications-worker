import type { CurrentEvent } from "../types";

/** Rails の current_event: 有効な回次のうち最後に作ったもの、なければ最初の回次 */
export async function findCurrentEvent(db: D1Database): Promise<CurrentEvent | null> {
  const active = await db.prepare(
    "SELECT id, name FROM events WHERE is_active = 1 ORDER BY created_at DESC, id DESC LIMIT 1",
  ).first<CurrentEvent>();
  if (active) return active;
  return db.prepare("SELECT id, name FROM events ORDER BY id LIMIT 1").first<CurrentEvent>();
}
