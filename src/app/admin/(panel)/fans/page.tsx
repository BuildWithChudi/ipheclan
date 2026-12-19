import { Download } from "lucide-react";
import { requireAdmin } from "@/lib/commerce/auth";
import { btnGhost, h1, pill, pillOn } from "@/components/admin/ui";
import { getRepo } from "@/lib/commerce/repo";

export default async function FansPage() {
  requireAdmin();
  const repo = await getRepo();
  const fans = await repo.listFans();
  const reachable = fans.filter((f) => f.marketingConsent).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className={h1}>Fans</h1>
          <p className="mt-3 font-mono text-xs uppercase tracking-widest text-muted">
            {fans.length} {fans.length === 1 ? "person" : "people"} · {reachable} said yes to messages
          </p>
        </div>
        <a href="/admin/export/fans" className={btnGhost}>
          <Download size={14} /> CSV
        </a>
      </div>

      <p className="max-w-xl font-sans text-sm leading-relaxed text-muted">
        Everyone who bought or joined a waitlist. This list is yours, whatever
        happens to any platform. Only message the people marked{" "}
        <span className="text-fg">OK to message</span> about anything other than
        what they bought: the rest did not agree to it.
      </p>

      {fans.length === 0 ? (
        <p className="font-sans text-sm text-muted">Nobody yet. The first buyer or waitlister shows up here.</p>
      ) : (
        <ul className="border-t border-line">
          {fans.map((f) => (
            <li key={f.id} className="flex items-start justify-between gap-4 border-b border-line py-4">
              <div className="min-w-0">
                <p className="truncate font-sans text-base text-fg">{f.name || "No name given"}</p>
                <p className="mt-1 truncate font-sans text-sm text-muted">
                  <a href={`mailto:${f.email}`} className="underline-offset-4 hover:underline">
                    {f.email}
                  </a>
                  {f.phone ? (
                    <>
                      {" · "}
                      <a href={`tel:${f.phone}`} className="underline-offset-4 hover:underline">
                        {f.phone}
                      </a>
                    </>
                  ) : null}
                </p>
                <p className="mt-1 truncate font-mono text-xs uppercase tracking-widest text-muted">
                  {[f.city, f.instagram ? `@${f.instagram}` : "", f.source === "both" ? "buyer + waitlist" : f.source]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {f.waitingFor?.length ? (
                  <p className="mt-1 truncate font-sans text-sm text-muted">Waiting for: {(f.waitingFor ?? []).join(", ")}</p>
                ) : null}
              </div>
              <span className={`${pill} shrink-0 ${f.marketingConsent ? pillOn : "border-line text-muted"}`}>
                {f.marketingConsent ? "OK to message" : "No promos"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
