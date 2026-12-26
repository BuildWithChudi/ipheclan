"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDeps, requestOrigin } from "@/lib/commerce/app";
import { createLogin, devSignIn, requireAdmin, signIn, signOut } from "@/lib/commerce/auth";
import { adminEmails, resendEnv, siteUrl, supabaseEnv } from "@/lib/commerce/env";
import { sendOrderEmail, sendRestockEmails, sendThanksEmails } from "@/lib/commerce/email";
import { formatMoney, slugify, zonedInputToIso } from "@/lib/commerce/format";
import { getRepo } from "@/lib/commerce/repo";
import { checkIn, publishBlockers, refundOrder, unitsLeft, GUEST_MAX, issueGuestTickets } from "@/lib/commerce/service";
import { storeProductPhoto } from "@/lib/commerce/storage";
import { PRODUCT_BUCKET } from "@/lib/commerce/supabase";
import type { OrderDetail } from "@/lib/commerce/types";
import type { CheckInResult, DeliveryZone, Guest, ProductKind, ProductStatus } from "@/lib/commerce/types";

export type AdminFormState = { ok?: boolean; message?: string; fields?: Record<string, string> };

const text = (form: FormData, key: string, max = 4000) =>
  String(form.get(key) ?? "").trim().slice(0, max);

/** "15000" or "15,000.50" in major units -> minor units. */
function toMinor(raw: string): number | null {
  const n = Number(raw.replace(/[,\s]/g, ""));
  if (!Number.isFinite(n) || n < 0 || n > 10_000_000) return null;
  return Math.round(n * 100);
}

function toInt(raw: string, min: number, max: number): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

// ---- session ----------------------------------------------------------------

export async function loginAction(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const result = await signIn(text(form, "email", 200), String(form.get("password") ?? ""));
  if (result === "unreachable") {
    return { message: "Can't reach the sign-in service right now. This is a connection problem, not your password. Try again in a moment." };
  }
  if (result !== "ok") return { message: "That email and password don't match an admin account." };
  redirect("/admin");
}

export async function devLoginAction() {
  if (devSignIn()) redirect("/admin");
}

export async function logoutAction() {
  signOut();
  redirect("/admin/login");
}

// ---- team -------------------------------------------------------------------

export async function addTeamMemberAction(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  requireAdmin();
  const email = text(form, "email", 200).toLowerCase();
  const password = String(form.get("password") ?? "");
  const role = form.get("role") === "owner" ? "owner" : "door";
  const fields: Record<string, string> = {};
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) fields.email = "Enter a valid email address.";
  if (password.length < 10) fields.password = "Use at least 10 characters.";
  if (Object.keys(fields).length > 0) return { message: "Check the highlighted details.", fields };

  const login = await createLogin(email, password);
  if (login === "failed") {
    return { message: "Couldn't create that login. Check the email and try again." };
  }
  const repo = await getRepo();
  await repo.saveTeamMember(email, role);
  revalidatePath("/admin", "layout");
  return {
    ok: true,
    message:
      login === "exists"
        ? `${email} added. That email already had a login with us, so their existing password still applies; the one typed here was not used.`
        : `${email} added. They can sign in at /admin with that password.`,
  };
}

export async function removeTeamMemberAction(form: FormData) {
  const me = requireAdmin();
  const email = text(form, "email", 200).toLowerCase();
  // Nobody removes themselves by accident, and the owners named in the
  // server settings are not on this list to begin with.
  if (!email || email === me.email || adminEmails().includes(email)) return;
  const repo = await getRepo();
  await repo.removeTeamMember(email);
  revalidatePath("/admin", "layout");
}

// ---- switches ---------------------------------------------------------------

export async function setEventStatusAction(form: FormData) {
  requireAdmin();
  const repo = await getRepo();
  const event = await repo.getEvent(text(form, "eventId"));
  if (!event) return;
  const publish = form.get("status") === "published";
  if (publish) {
    const tickets = await repo.listProducts({ eventId: event.id, kind: "ticket" });
    if (publishBlockers(event, tickets).length > 0) {
      redirect(`/admin/events/${event.id}?blocked=1`);
    }
  }
  await repo.saveEvent({ ...event, status: publish ? "published" : "draft" });
  revalidatePath("/admin", "layout");
}

export async function setShopVisibleAction(form: FormData) {
  requireAdmin();
  const repo = await getRepo();
  await repo.updateSettings({ shopVisible: form.get("visible") === "1" });
  revalidatePath("/admin", "layout");
}

// ---- events -----------------------------------------------------------------

const ZONES = ["Africa/Lagos", "Europe/London", "America/Toronto"];

export async function saveEventAction(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  requireAdmin();
  const repo = await getRepo();
  const id = text(form, "id") || undefined;
  const existing = id ? await repo.getEvent(id) : null;
  if (id && !existing) return { message: "That event no longer exists." };

  const fields: Record<string, string> = {};
  const title = text(form, "title", 120);
  if (title.length < 2) fields.title = "Give the event a name.";
  const slug = slugify(text(form, "slug", 80) || title);
  if (!slug) fields.slug = "Use letters and numbers.";
  const timezone = ZONES.includes(text(form, "timezone")) ? text(form, "timezone") : "Africa/Lagos";
  const when = text(form, "startsAt");
  const startsAt = when ? zonedInputToIso(when, timezone) : null;
  if (when && !startsAt) fields.startsAt = "That date doesn't look right.";
  const country = text(form, "country", 2).toUpperCase();
  if (country && !/^[A-Z]{2}$/.test(country)) fields.country = "Use a two-letter code, like NG.";
  if (Object.keys(fields).length) return { message: "Check the highlighted fields.", fields };

  const draft = {
    id,
    slug,
    title,
    summary: text(form, "summary", 300),
    description: text(form, "description", 6000),
    startsAt,
    timezone,
    venue: text(form, "venue", 160) || null,
    address: text(form, "address", 240) || null,
    city: text(form, "city", 80) || null,
    country: country || null,
    clientTodo: text(form, "clientTodo", 1000) || null,
    status: existing?.status ?? ("draft" as const),
  };

  // A live event that no longer passes the checks goes back to draft.
  let message = "Saved.";
  if (existing?.status === "published") {
    const tickets = await repo.listProducts({ eventId: existing.id, kind: "ticket" });
    const blockers = publishBlockers({ ...existing, ...draft, id: existing.id }, tickets);
    if (blockers.length > 0) {
      draft.status = "draft";
      message = "Saved, and taken off the site because it is missing details.";
    }
  }

  try {
    const saved = await repo.saveEvent(draft);
    revalidatePath("/admin", "layout");
    if (!id) redirect(`/admin/events/${saved.id}`);
    return { ok: true, message };
  } catch (err) {
    if ((err as Error).message === "slug_taken") {
      return { message: "Check the highlighted fields.", fields: { slug: "Another event already uses that link." } };
    }
    throw err;
  }
}

// ---- products ---------------------------------------------------------------

function isOurPhoto(url: string) {
  // Pictures that ship with the site itself (public/merch), such as the
  // designer's tee artwork. Kept when the admin saves a product.
  if (/^\/merch\/[a-z0-9-]+\.(webp|png|jpg)$/.test(url)) return true;
  if (url.startsWith("data:image/")) return !supabaseEnv(); // local development only
  const env = supabaseEnv();
  return !!env && url.startsWith(`${env.url}/storage/v1/object/public/${PRODUCT_BUCKET}/`);
}

export async function uploadPhotoAction(form: FormData): Promise<{ url?: string; error?: string }> {
  requireAdmin();
  const file = form.get("photo");
  if (!(file instanceof File)) return { error: "No photo received." };
  try {
    return { url: await storeProductPhoto(file) };
  } catch (err) {
    return { error: (err as Error).message };
  }
}

export async function saveProductAction(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  requireAdmin();
  const repo = await getRepo();
  const id = text(form, "id") || undefined;
  const existing = id ? await repo.getProduct(id) : null;
  if (id && !existing) return { message: "That product no longer exists." };

  const fields: Record<string, string> = {};
  const kind = (existing?.kind ?? (form.get("kind") === "ticket" ? "ticket" : "merch")) as ProductKind;
  const name = text(form, "name", 120);
  if (name.length < 2) fields.name = "Give it a name.";
  const slug = slugify(text(form, "slug", 80) || name);
  if (!slug) fields.slug = "Use letters and numbers.";
  const priceMinor = toMinor(text(form, "price"));
  if (priceMinor === null) fields.price = "Enter a price, numbers only.";
  const maxPerOrder = toInt(text(form, "maxPerOrder") || "4", 1, 20);
  if (maxPerOrder === null) fields.maxPerOrder = "Between 1 and 20.";
  const statusRaw = text(form, "status");
  const status: ProductStatus = statusRaw === "active" || statusRaw === "archived" ? statusRaw : "draft";
  const eventId = text(form, "eventId") || null;
  if (kind === "ticket" && !eventId) fields.eventId = "A ticket needs an event.";
  if (eventId && !(await repo.getEvent(eventId))) fields.eventId = "Choose an event.";
  if (status === "active" && !priceMinor) fields.price = "Set a price before making it active.";

  let variants: { id?: string; name: string; stock: number }[] = [];
  if (kind === "merch") {
    try {
      const rows = JSON.parse(text(form, "variants", 8000) || "[]") as { id?: string; name?: string; stock?: number }[];
      variants = rows
        .map((r) => ({ id: r.id || undefined, name: String(r.name ?? "").trim().slice(0, 24), stock: Number(r.stock) }))
        .filter((r) => r.name);
      if (variants.some((v) => !Number.isInteger(v.stock) || v.stock < 0 || v.stock > 100_000)) {
        fields.variants = "Stock must be a whole number.";
      }
      if (new Set(variants.map((v) => v.name.toLowerCase())).size !== variants.length) {
        fields.variants = "Two sizes have the same name.";
      }
    } catch {
      fields.variants = "Couldn't read the sizes.";
    }
  }
  const stock = variants.length > 0 ? 0 : toInt(text(form, "stock") || "0", 0, 100_000);
  if (stock === null) fields.stock = "A whole number, 0 or more.";

  let photos: string[] = [];
  try {
    photos = (JSON.parse(text(form, "photos", 4_000_000) || "[]") as string[])
      .filter((u) => typeof u === "string" && isOurPhoto(u))
      .slice(0, 6);
  } catch {
    photos = [];
  }

  if (Object.keys(fields).length) return { message: "Check the highlighted fields.", fields };

  const settings = await repo.getSettings();
  try {
    const saved = await repo.saveProduct({
      id,
      kind,
      slug,
      name,
      description: text(form, "description", 4000),
      priceMinor: priceMinor!,
      currency: existing?.currency ?? settings.currency,
      stock: stock!,
      maxPerOrder: maxPerOrder!,
      status,
      eventId,
      photos,
      variants,
    });
    revalidatePath("/admin", "layout");
    if (!id) redirect(`/admin/products/${saved.id}`);
    return { ok: true, message: "Saved." };
  } catch (err) {
    if ((err as Error).message === "slug_taken") {
      return { message: "Check the highlighted fields.", fields: { slug: "Another product already uses that link." } };
    }
    throw err;
  }
}

// ---- settings ---------------------------------------------------------------

export async function saveDeliveryAction(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  requireAdmin();
  const repo = await getRepo();
  let delivery: DeliveryZone[] = [];
  try {
    const rows = JSON.parse(text(form, "delivery", 4000) || "[]") as { country?: string; fee?: string }[];
    for (const row of rows) {
      const country = String(row.country ?? "").trim().toUpperCase();
      if (!country) continue;
      const feeMinor = toMinor(String(row.fee ?? "0") || "0");
      if (!/^[A-Z]{2}$/.test(country)) return { message: `"${country}" is not a two-letter country code.` };
      if (feeMinor === null) return { message: `The fee for ${country} is not a number.` };
      if (delivery.some((d) => d.country === country)) return { message: `${country} is listed twice.` };
      delivery.push({ country, feeMinor });
    }
  } catch {
    return { message: "Couldn't read the delivery list." };
  }
  await repo.updateSettings({ delivery });
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Saved." };
}

// ---- orders -----------------------------------------------------------------

export async function refundOrderAction(form: FormData) {
  requireAdmin();
  const orderId = text(form, "orderId");
  const deps = await getDeps();
  const res = await refundOrder(deps, orderId);
  revalidatePath("/admin", "layout");
  redirect(`/admin/orders/${orderId}?note=${res.ok ? "refunded" : res.error}`);
}

export async function resendEmailAction(form: FormData) {
  requireAdmin();
  const orderId = text(form, "orderId");
  const deps = await getDeps();
  const order = await deps.repo.getOrder(orderId);
  let note = "not_paid";
  if (order?.status === "paid" && deps.onPaid) {
    try {
      await deps.onPaid(order);
      note = "sent";
    } catch (err) {
      console.error("[commerce] resend failed", err);
      note = "send_failed";
    }
  }
  redirect(`/admin/orders/${orderId}?note=${note}`);
}

export async function clearAttentionAction(form: FormData) {
  requireAdmin();
  const repo = await getRepo();
  await repo.flagOrder(text(form, "orderId"), null);
  revalidatePath("/admin", "layout");
}

// ---- door -------------------------------------------------------------------

export async function checkInAction(scanned: string): Promise<CheckInResult> {
  const admin = requireAdmin("door");
  const deps = await getDeps();
  return checkIn(deps, scanned, admin.email);
}

export async function searchGuestsAction(q: string): Promise<Guest[]> {
  requireAdmin("door");
  const query = q.trim().slice(0, 60);
  if (query.length < 2) return [];
  const repo = await getRepo();
  return (await repo.listGuests({ q: query })).slice(0, 12);
}

/**
 * Emails everyone still waiting on an item that it is in. Only works while the
 * item can actually be bought, and each person is only ever told once.
 */
export async function notifyWaitlistAction(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  requireAdmin();
  const productId = String(form.get("productId") ?? "");
  const repo = await getRepo();
  await repo.expireOrders();
  const product = await repo.getProduct(productId).catch(() => null);
  if (!product) return { message: "That item no longer exists." };
  if (product.status !== "active" || unitsLeft(product) < 1) {
    return { message: "Put it on sale with stock first. Telling people before they can buy wastes the one message." };
  }
  if (!resendEnv()) return { message: "Email is not connected yet. Copy the addresses instead." };

  const waiting = (await repo.listWaiting({ productId })).filter((w) => !w.notifiedAt);
  if (waiting.length === 0) return { ok: true, message: "Everyone waiting has already been told." };

  const event = product.eventId ? await repo.getEvent(product.eventId) : null;
  const isTicket = product.kind === "ticket" && !!event;
  const result = await sendRestockEmails(
    {
      id: product.id,
      name: isTicket ? event!.title : product.name,
      isTicket,
      url: `${siteUrl()}${isTicket ? `/events/${event!.slug}` : `/shop/${product.slug}`}`,
      priceLabel: formatMoney(product.priceMinor, product.currency),
    },
    waiting.map((w) => ({ email: w.email, name: w.name }))
  );
  if (result.sent.length > 0) await repo.markWaitlistNotified(productId, result.sent);
  revalidatePath("/admin", "layout");

  const left = waiting.length - result.sent.length;
  if (result.stopped) {
    return { message: `Emailed ${result.sent.length} of ${waiting.length}. ${result.stopped}${left ? ` ${left} still to tell.` : ""}` };
  }
  return { ok: true, message: `Emailed ${result.sent.length} ${result.sent.length === 1 ? "person" : "people"}. They will not be emailed about this again.` };
}


// ---- sample email -----------------------------------------------------------

/**
 * Sends the signed-in admin a copy of the ticket email, filled with made-up
 * order details for the next event. Nothing is saved, no ticket exists, and
 * the code in it opens nothing. It is for checking how the email looks.
 */
export async function sendSampleEmailAction(_prev: AdminFormState, _form: FormData): Promise<AdminFormState> {
  void _form;
  const admin = requireAdmin();
  if (!resendEnv()) return { message: "Email is not connected yet, so there is nothing to send." };
  const repo = await getRepo();
  const events = await repo.listEvents({});
  const event =
    events.find((e) => e.status === "published" && e.startsAt && new Date(e.startsAt).getTime() > Date.now()) ?? events[0] ?? null;
  if (!event) return { message: "Add an event first. The sample uses its name, date and place." };
  const ticket = (await repo.listProducts({})).find((p) => p.kind === "ticket" && p.eventId === event.id);
  const price = ticket?.priceMinor ?? 0;
  const now = new Date().toISOString();
  const order = {
    id: "sample",
    number: "IPH-SAMPLE",
    status: "paid",
    customerId: "sample",
    eventId: event.id,
    currency: ticket?.currency ?? "NGN",
    subtotalMinor: price,
    deliveryMinor: 0,
    totalMinor: price,
    shipping: null,
    reservedUntil: now,
    provider: null,
    providerRef: null,
    paymentRef: null,
    refundRef: null,
    paidAt: now,
    refundedAt: null,
    attention: null,
    createdAt: now,
    customer: { id: "sample", email: admin.email, name: "Sample Guest", phone: "", city: "", country: "", instagram: "", marketingConsent: false, consentAt: null, createdAt: now },
    items: [{ id: "sample", productId: ticket?.id ?? "sample", variantId: null, kind: "ticket", name: ticket?.name ?? "Ticket", variantName: null, unitPriceMinor: price, quantity: 1 }],
    tickets: [{ id: "sample", code: "SAMPLE000000", orderId: "sample", eventId: event.id, productId: ticket?.id ?? "sample", holderName: "Sample Guest", status: "valid", checkedInAt: null, checkedInBy: null, createdAt: now }],
  } as unknown as OrderDetail;
  try {
    await sendOrderEmail(order, event, requestOrigin(), { sample: true });
    // A second copy with the Gmail dark-mode counter-measures, to compare.
    await sendOrderEmail(order, event, requestOrigin(), { sample: true, gmailTrial: true });
  } catch (err) {
    return { message: `The email service refused it: ${err instanceof Error ? err.message.slice(0, 160) : "unknown reason"}` };
  }
  return { ok: true, message: `Sent two to ${admin.email}: the real one, and "Sample B", a trial fix for the Gmail app in dark mode. Check spam too.` };
}

// ---- thank-you email --------------------------------------------------------

/** Everyone scanned in at this event, one entry per email address. */
async function checkedInPeople(eventId: string) {
  const repo = await getRepo();
  const seen = new Set<string>();
  return (await repo.listGuests({ eventId }))
    .filter((g) => g.checkedInAt && g.status !== "void" && g.email)
    .filter((g) => {
      const key = g.email.trim().toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((g) => ({ email: g.email.trim(), name: g.holderName }));
}

/**
 * After the event: one thank-you to each person who was scanned in. The
 * message is whatever the owner typed. Refuses before the event starts and
 * when nobody has been scanned in.
 */
export async function sendThanksAction(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  requireAdmin();
  const eventId = String(form.get("eventId") ?? "");
  const message = text(form, "message", 1200);
  const repo = await getRepo();
  const event = await repo.getEvent(eventId).catch(() => null);
  if (!event) return { message: "That event no longer exists." };
  if (!event.startsAt || new Date(event.startsAt).getTime() > Date.now()) {
    return { message: "This is for after the event. It unlocks once the start time has passed." };
  }
  if (message.length < 10) return { message: "Write the message first. A sentence or two is enough.", fields: { message } };
  if (/https?:\/\/|www\./i.test(message)) {
    return { message: "Leave links out of this one. Mail apps treat a thank-you with links as an advert.", fields: { message } };
  }
  if (!resendEnv()) return { message: "Email is not connected yet.", fields: { message } };
  const people = await checkedInPeople(eventId);
  if (people.length === 0) return { message: "Nobody was scanned in at the door, so there is nobody to thank yet.", fields: { message } };

  const result = await sendThanksEmails(event, people, message, requestOrigin());
  if (result.stopped) {
    return { message: `Emailed ${result.sent.length} of ${people.length}. ${result.stopped}`, fields: { message } };
  }
  return { ok: true, message: `Sent to ${result.sent.length} ${result.sent.length === 1 ? "person" : "people"}. Pressing again today will not send it twice.` };
}


// ---- guest tickets ----------------------------------------------------------

const GUEST_ERRORS: Record<string, string> = {
  bad_quantity: `Choose between 1 and ${GUEST_MAX} tickets.`,
  no_event: "This event is still a draft. Put it live first, then give tickets.",
  event_over: "This event has passed, so no more tickets can be given for it.",
  no_ticket: "This event has no ticket on sale to give from.",
  out_of_stock: "Not enough spots left for that many. Raise the number of spots on the ticket first, or give fewer.",
  unavailable: "That could not be done right now. Nothing was issued. Try again.",
  failed: "Something went wrong and nothing was issued. Try again.",
};

/**
 * Owner only. Gives free tickets for an event to one person: same ticket,
 * same email, same scan at the door, nothing charged.
 */
export async function giveTicketsAction(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const admin = requireAdmin("owner");
  const eventId = text(form, "eventId", 64);
  const name = text(form, "guestName", 80).replace(/\s+/g, " ");
  const email = text(form, "guestEmail", 160).toLowerCase();
  const quantity = Number(text(form, "quantity", 3));
  const fields: Record<string, string> = {};
  if (name.length < 2) fields.guestName = "Their name, as it should show at the door.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) fields.guestEmail = "That email does not look right. The ticket is sent there.";
  if (Object.keys(fields).length) return { fields };

  const deps = await getDeps();
  const res = await issueGuestTickets(deps, { eventId, name, email, quantity, issuedBy: admin.email });
  if (!res.ok) return { message: GUEST_ERRORS[res.error] ?? GUEST_ERRORS.failed };

  revalidatePath("/admin", "layout");
  revalidatePath("/events", "layout");
  const n = res.order.tickets.length;
  return {
    ok: true,
    message: res.emailed
      ? `Done. ${n} ${n === 1 ? "ticket" : "tickets"} sent to ${email} (${res.order.number}).`
      : `${n} ${n === 1 ? "ticket was" : "tickets were"} issued (${res.order.number}) but the email did not send. Open the order and press "Send the confirmation again".`,
  };
}
