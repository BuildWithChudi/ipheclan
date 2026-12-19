import { redirect } from "next/navigation";

// Setup was one long page. It is now Events, Shop and Team; old links land here.
export default function SetupPage() {
  redirect("/admin/events");
}
