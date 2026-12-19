"use server";

import { redirect } from "next/navigation";
import { getDeps, requestIpHash } from "@/lib/commerce/app";
import { getRepo } from "@/lib/commerce/repo";
import {
  CHECKOUT_MESSAGES,
  startCheckout,
  type CheckoutItem,
} from "@/lib/commerce/service";
import { parseCustomer, parseShipping, type FieldErrors } from "@/lib/commerce/validate";

export type FormState = {
  ok?: boolean;
  message?: string;
  fields?: FieldErrors;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseItems(raw: FormDataEntryValue | null): CheckoutItem[] | null {
  try {
    const parsed: unknown = JSON.parse(String(raw ?? ""));
    if (!Array.isArray(parsed) || parsed.length === 0 || parsed.length > 12) return null;
    const items: CheckoutItem[] = [];
    for (const row of parsed) {
      const { productId, variantId, quantity } = row as Record<string, unknown>;
      if (typeof productId !== "string" || !UUID.test(productId)) return null;
      if (variantId != null && (typeof variantId !== "string" || !UUID.test(variantId))) return null;
      if (typeof quantity !== "number" || !Number.isInteger(quantity)) return null;
      items.push({ productId, variantId: variantId ?? null, quantity });
    }
    return items;
  } catch {
    return null;
  }
}

/** Guest checkout. On success the buyer is sent to the payment provider. */
export async function startCheckoutAction(_prev: FormState, form: FormData): Promise<FormState> {
  // A field real people never see or fill. Bots do.
  if (form.get("website")) return { message: "Something went wrong. Try again." };

  const raw = Object.fromEntries(form.entries());
  const items = parseItems(form.get("items"));
  if (!items) return { message: CHECKOUT_MESSAGES.empty };

  const { customer, errors } = parseCustomer(raw);
  const wantsDelivery = form.get("mode") === "shop";
  const ship = wantsDelivery ? parseShipping(raw) : null;
  const fields = { ...errors, ...(ship?.errors ?? {}) };
  if (Object.keys(fields).length > 0) {
    return { message: "Check the highlighted details.", fields };
  }
  if (ship && !customer.country) customer.country = ship.shipping.country;

  const deps = await getDeps();
  const result = await startCheckout(deps, {
    items,
    customer,
    shipping: ship?.shipping ?? null,
    ipHash: requestIpHash(),
  });
  if (!result.ok) return { message: CHECKOUT_MESSAGES[result.error] };

  redirect(result.payUrl);
}

export async function joinWaitlistAction(_prev: FormState, form: FormData): Promise<FormState> {
  if (form.get("website")) return { ok: true };

  const productId = String(form.get("productId") ?? "");
  if (!UUID.test(productId)) return { message: "Something went wrong. Try again." };

  const { customer, errors } = parseCustomer(Object.fromEntries(form.entries()));
  // A list only needs somewhere to reach you. Name and number are optional
  // here (they are still required to buy), so empty ones are not errors.
  if (!customer.name) delete errors.name;
  if (!customer.phone) delete errors.phone;
  if (Object.keys(errors).length > 0) {
    return { message: "Check the highlighted details.", fields: errors };
  }

  const repo = await getRepo();
  const product = await repo.getProduct(productId);
  const event = product?.eventId ? await repo.getEvent(product.eventId) : null;
  // Two lists exist: a published event's ticket, and a shop item (merch with
  // no event) that people want to hear about when it drops.
  const ticketList = product?.kind === "ticket" && event?.status === "published";
  const shopList = product?.kind === "merch" && !product.eventId;
  if (!product || product.status !== "active" || !(ticketList || shopList)) {
    return { message: "This list is closed." };
  }

  await repo.joinWaitlist({ productId, customer });
  return { ok: true };
}
