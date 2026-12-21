/**
 * Shared by the server layout and the client toggle. It lives in a plain
 * module on purpose: a constant exported from a "use client" file reaches a
 * server component as a reference object, not as its value, and the layout
 * then looks up a cookie that does not exist (the theme was forgotten on
 * every reload until 21 Dec 2026 for exactly this reason).
 */
export const THEME_COOKIE = "iphe_admin_theme";
export type AdminTheme = "dark" | "light";
