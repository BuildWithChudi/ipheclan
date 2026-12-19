"use client";

import { useFormState } from "react-dom";
import { addTeamMemberAction, type AdminFormState } from "@/app/admin/actions";
import { AdminField, SaveButton } from "./FormBits";
import { input, label } from "./ui";
import Select from "@/components/ui/Select";

/** Adds someone to the admin: their email, a starting password, and what they may do. */
export default function TeamForm() {
  const [state, action] = useFormState<AdminFormState, FormData>(addTeamMemberAction, {});
  return (
    <form action={action} className="flex flex-col gap-5" key={state.ok ? state.message : "form"}>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <AdminField label="Email" name="email" type="email" autoComplete="off" required error={state.fields?.email} />
        <AdminField
          label="Starting password"
          name="password"
          type="text"
          autoComplete="off"
          minLength={10}
          required
          error={state.fields?.password}
          hint="At least 10 characters. Send it to them privately and ask them to keep it safe."
        />
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="role" className={label}>
          What they can do
        </label>
        <Select
          id="role"
          name="role"
          defaultValue="door"
          className="sm:max-w-md"
          options={[
            { value: "door", label: "Door: scan tickets and see the guest list" },
            { value: "owner", label: "Owner: everything, including money and this list" },
          ]}
        />
      </div>
      {state.message ? (
        <p role="status" className={`font-sans text-sm ${state.ok ? "text-fg" : "text-danger"}`}>
          {state.message}
        </p>
      ) : null}
      <div>
        <SaveButton pending="Adding">Add to the team</SaveButton>
      </div>
    </form>
  );
}
