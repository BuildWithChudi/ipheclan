import { ogCard, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og";

export const runtime = "edge";
export const alt = "Iphe events — meet the Clan in person.";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return ogCard("Events · Iphe", "In Person", "Meet and greets, pop-ups and nights out with the Clan.");
}
