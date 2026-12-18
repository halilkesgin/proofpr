import { notFound } from "next/navigation";
import { getEvent } from "@/lib/events";

export const dynamic = "force-dynamic";

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const event = await getEvent(Number(id));
  if (!event) notFound();
  return (
    <main data-prwitness-ready="true">
      <h1>{event.title}</h1>
      <p>{event.starts_at}</p>
      <p>
        {event.venue_name}, {event.city}
      </p>
    </main>
  );
}
