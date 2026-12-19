"use client";

import { useFormState } from "react-dom";
import { loginAction, type AdminFormState } from "@/app/admin/actions";
import { AdminField, FormMessage, SaveButton } from "./FormBits";

export default function LoginForm() {
  const [state, action] = useFormState<AdminFormState, FormData>(loginAction, {});
  return (
    <form action={action} className="mt-10 flex flex-col gap-5">
      <AdminField label="Email" name="email" type="email" inputMode="email" autoComplete="username" required />
      <AdminField label="Password" name="password" type="password" autoComplete="current-password" required />
      <FormMessage state={state} />
      <SaveButton pending="Signing in">Sign in</SaveButton>
    </form>
  );
}
