import type { EventRecord } from "./types";

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");

/** Where the venue is, as one line. */
export function eventPlace(event: EventRecord) {
  return [event.venue, event.address, event.city].filter(Boolean).join(", ");
}

/** A Google Maps search link for the venue. Null until there is a venue. */
export function mapsUrl(event: EventRecord) {
  if (!event.venue) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(eventPlace(event))}`;
}

/** The event as calendar-file text. Four hours long unless told otherwise. */
export function calendarIcs(event: EventRecord, url: string, hours = 4) {
  if (!event.startsAt) return null;
  const start = new Date(event.startsAt);
  const end = new Date(start.getTime() + hours * 3_600_000);
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Iphe Clan//Events//EN",
    "BEGIN:VEVENT",
    `UID:${event.slug}@ipheclan.com`,
    `DTSTAMP:${stamp(start)}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(event.title.replace(/\s+·\s+/g, ", "))}`,
    `LOCATION:${esc(eventPlace(event))}`,
    `DESCRIPTION:${esc(`Your ticket: ${url}`)}`,
    `URL:${url}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT3H",
    "ACTION:DISPLAY",
    "DESCRIPTION:Today. Have your QR code ready.",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  return ics;
}

/**
 * The calendar file inlined as a data URL, so "Add to calendar" on the ticket
 * page needs no round trip. Emails link to /t/<code>/calendar instead: mail
 * apps do not open data URLs.
 */
export function calendarHref(event: EventRecord, url: string, hours = 4) {
  const ics = calendarIcs(event, url, hours);
  return ics ? `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}` : null;
}
