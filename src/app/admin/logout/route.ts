import { NextResponse } from "next/server";
import { signOut } from "@/lib/commerce/auth";

export const dynamic = "force-dynamic";

/**
 * Clears the admin session and returns to sign-in. Used when someone's access
 * has been removed while they were signed in (cookies can only be changed
 * from a route or an action, not while rendering a page).
 */
export function GET(request: Request) {
  signOut();
  return NextResponse.redirect(new URL("/admin/login", request.url));
}
