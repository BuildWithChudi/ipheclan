/**
 * Routes that render with none of the marketing chrome: no intro loader, nav,
 * footer, smooth scroll, page-transition panel, custom cursor or grain.
 *  - /admin is a tool used one-handed at a door; it has its own shell.
 *  - /live is a transparent stream overlay; anything extra would show on air.
 */
const BARE = ["/admin", "/live"];

/** Pages where someone is paying or holding a ticket: one-line footer only. */
const SLIM = ["/checkout", "/o", "/t", "/mock-pay"];

export const isSlimPath = (pathname: string) =>
  SLIM.some((p) => pathname === p || pathname.startsWith(`${p}/`));

export const isBarePath = (pathname: string) =>
  BARE.some((p) => pathname === p || pathname.startsWith(`${p}/`));
