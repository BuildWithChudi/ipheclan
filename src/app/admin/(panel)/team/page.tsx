import { ConfirmSubmit } from "@/components/admin/FormBits";
import { PageHead } from "@/components/admin/Notices";
import TeamForm from "@/components/admin/TeamForm";
import { card, label, pill } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/commerce/auth";
import { adminEmails } from "@/lib/commerce/env";
import { getRepo } from "@/lib/commerce/repo";
import { removeTeamMemberAction } from "../../actions";

export default async function TeamAdminPage() {
  const me = requireAdmin();
  const repo = await getRepo();
  const team = await repo.listTeam();
  const fixedOwners = adminEmails();
  const others = team.filter((m) => !fixedOwners.includes(m.email));

  return (
    <div className="flex flex-col gap-10">
      <PageHead
        title="Team"
        intro="Who can sign in here. Owners can do everything. Door can only scan tickets and see the guest list, which is all the person at the entrance needs."
      />

      <section>
        <h2 className={label}>People · {fixedOwners.length + others.length}</h2>
        <ul className="mt-3 border-t border-line">
          {fixedOwners.map((email) => (
            <li key={email} className="flex items-center justify-between gap-4 border-b border-line py-4">
              <span className="min-w-0 truncate font-sans text-base text-fg">
                {email}
                {email === me.email ? <span className="text-muted"> (you)</span> : null}
              </span>
              <span className={`${pill} shrink-0 border-fg text-fg`}>Owner · fixed</span>
            </li>
          ))}
          {others.map((m) => (
            <li key={m.email} className="flex flex-wrap items-center justify-between gap-4 border-b border-line py-4">
              <span className="min-w-0 truncate font-sans text-base text-fg">
                {m.email}
                {m.email === me.email ? <span className="text-muted"> (you)</span> : null}
              </span>
              <span className="flex items-center gap-3">
                <span className={`${pill} shrink-0 ${m.role === "owner" ? "border-fg text-fg" : "border-muted text-muted"}`}>
                  {m.role === "owner" ? "Owner" : "Door"}
                </span>
                {m.email !== me.email ? (
                  <form action={removeTeamMemberAction}>
                    <input type="hidden" name="email" value={m.email} />
                    <ConfirmSubmit confirm="Yes, remove">Remove</ConfirmSubmit>
                  </form>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 max-w-xl font-sans text-sm text-muted">
          Fixed owners are set in the site&apos;s server settings, so there is always a way back in. They can&apos;t be removed here.
        </p>
      </section>

      <section>
        <h2 className={label}>Add someone</h2>
        <div className={`${card} mt-3 p-5 sm:p-6`}>
          <TeamForm />
        </div>
      </section>
    </div>
  );
}
