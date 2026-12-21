import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { PageHead } from "@/components/admin/Notices";
import { requireAdmin } from "@/lib/commerce/auth";

const LINKS = [
  { href: "/admin/events", name: "Events", note: "Details, tickets, and the publish switch" },
  { href: "/admin/shop", name: "Shop", note: "Merch, stock and delivery" },
  { href: "/admin/fans", name: "Fans", note: "Everyone who bought or joined a list" },
  { href: "/admin/team", name: "Team", note: "Who can sign in here" },
];

/** Phones only reach this from the tab bar: the sections that don't fit in it. */
export default function MoreAdminPage() {
  requireAdmin();
  return (
    <div className="flex flex-col gap-8">
      <PageHead title="More" intro="The rest of the admin." />
      <ul className="border-t border-line">
        {LINKS.map((l) => (
          <li key={l.href} className="border-b border-line">
            <Link href={l.href} className="flex min-h-16 items-center justify-between gap-4 py-4 -mx-3 px-3 transition-colors hover:bg-fg/[0.05] active:bg-fg/[0.09]">
              <span>
                <span className="block font-sans text-lg text-fg">{l.name}</span>
                <span className="mt-0.5 block font-sans text-sm text-muted">{l.note}</span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-muted" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
