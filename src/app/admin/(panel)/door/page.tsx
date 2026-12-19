import DoorScanner from "@/components/admin/DoorScanner";
import { requireAdmin } from "@/lib/commerce/auth";
import { getRepo } from "@/lib/commerce/repo";

export default async function DoorPage() {
  requireAdmin("door");
  const repo = await getRepo();
  const stats = await repo.getStats();
  const live = stats.events.filter((e) => e.status === "published");
  const scope = live.length > 0 ? live : stats.events;
  return (
    <div className="mx-auto max-w-xl">
      <DoorScanner
        initialIn={scope.reduce((n, e) => n + e.checkedIn, 0)}
        total={scope.reduce((n, e) => n + e.sold, 0)}
      />
    </div>
  );
}
