import { pool } from "./db";

export type EventRow = {
  id: number;
  title: string;
  starts_at: string;
  venue_name: string;
  city: string;
};

export async function getEvents(limit = 50): Promise<EventRow[]> {
  const { rows } = await pool.query<EventRow>(
    `select e.id, e.title, e.starts_at::text, v.name as venue_name, v.city
       from events e join venues v on v.id = e.venue_id
      order by e.starts_at, e.id
      limit $1`,
    [limit],
  );
  return rows;
}

export async function getEvent(id: number): Promise<EventRow | null> {
  const { rows } = await pool.query<EventRow>(
    `select e.id, e.title, e.starts_at::text, v.name as venue_name, v.city
       from events e join venues v on v.id = e.venue_id
      where e.id = $1`,
    [id],
  );
  return rows[0] ?? null;
}
