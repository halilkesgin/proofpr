import Link from "next/link";
import { getEvents } from "@/lib/events";

export const dynamic = "force-dynamic";

export default async function EventsPage() {
  const events = await getEvents();
  return (
    <main>
      <h1>Events</h1>
      <table data-prwitness-ready={events.length > 0 ? "true" : "empty"}>
        <tbody>
          {events.map((e) => (
            <tr key={e.id} data-testid="event-row">
              <td>
                <Link href={`/events/${e.id}`}>{e.title}</Link>
              </td>
              <td>{e.starts_at}</td>
              <td>
                {e.venue_name}, {e.city}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
