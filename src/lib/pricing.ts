// Single source of truth for order totals, shared by the checkout route
// (initial PaymentIntent) and the update-amount route (recompute on address
// or shipping-option change). Shipping itself is quoted live from Shippo by
// shipping-quote.ts; this file only applies it.

import { priceKitCents, kitLineName } from "./products";
import { applyCoupon } from "./coupons";

import { SHIPPING_FALLBACK_CENTS } from "./shipping-config";

/**
 * Order subtotal (cents) at/above which shipping is free.
 *
 * Set at $100 deliberately. At the old $50 the threshold sat exactly on the
 * 80-gallon kit's base price, so every Total Mayhem order shipped free on its
 * own and a 40-gallon kit got there with almost any add-on — which meant the
 * flat fee only ever applied to a bare 20-gallon kit. $100 makes add-on
 * orders actually carry shipping.
 */
export const SHIPPING_FREE_THRESHOLD_CENTS = 10000;

/**
 * Florida sales tax rate. The Slime Guys LLC (The Slime Co) has nexus in FL
 * only, so tax is collected solely on FL ship-to addresses. 7.5% is a flat
 * approximation (FL is 6% state + 0–1.5% county surtax) — matches rkpm.
 */
export const FL_TAX_RATE = 0.075;

export interface CartLineInput {
  id: string;
  quantity: number;
  name?: string;
  subtitle?: string;
  priceCents?: number;
  gallons?: number;
  color?: string;
  addons?: { id: string; name: string; priceCents: number; quantity: number }[];
}

export interface PricedCart {
  subtotalCents: number;
  /** Compact line items persisted to PI metadata for the order email. */
  lines: { n: string; q: number; c: number }[];
  description: string;
}

/**
 * Validate and price the cart. The per-item price is RECOMPUTED server-side
 * from each kit's gallon tier + add-on selection (see priceKitCents) — the
 * client-supplied priceCents is never trusted, so a tampered cart cannot
 * change what's charged.
 */
export function priceCart(items: CartLineInput[]): PricedCart {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("Cart is empty");
  }

  let subtotalCents = 0;
  const lines: PricedCart["lines"] = [];
  const descriptionParts: string[] = [];

  for (const item of items) {
    const qty =
      Number.isInteger(item.quantity) && item.quantity > 0 ? item.quantity : 1;
    // Trusted price + label derived from the kit configuration. Throws on an
    // unknown tier/add-on, which the routes surface as a 400.
    const unitCents = priceKitCents({
      gallons: item.gallons,
      color: item.color,
      addons: item.addons,
    });
    const name = kitLineName({
      gallons: item.gallons,
      color: item.color,
      addons: item.addons,
    });
    subtotalCents += unitCents * qty;
    lines.push({ n: name, q: qty, c: unitCents });
    descriptionParts.push(`${name}${qty > 1 ? ` x${qty}` : ""}`);
  }

  if (subtotalCents === 0) {
    throw new Error("Cart is empty");
  }

  return {
    subtotalCents,
    lines,
    description: descriptionParts.join(", ").slice(0, 500),
  };
}

/**
 * Shipping when there is no live quote: before the address is entered, or
 * when Shippo fails. Free at/above the threshold, the fallback rate below.
 */
export function computeShippingCents(subtotalCents: number): number {
  return subtotalCents >= SHIPPING_FREE_THRESHOLD_CENTS ? 0 : SHIPPING_FALLBACK_CENTS;
}

/** FL ship-to only; tax on subtotal (not shipping), mirroring rkpm. */
export function computeTaxCents(
  subtotalCents: number,
  country?: string | null,
  state?: string | null
): number {
  if (country === "US" && state === "FL") {
    return Math.round(subtotalCents * FL_TAX_RATE);
  }
  return 0;
}

export interface OrderTotals {
  subtotalCents: number;
  discountCents: number;
  couponCode: string | null;
  couponLabel: string | null;
  couponError: string | null;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
}

/**
 * The single place order totals are assembled, used by both checkout routes so
 * the two can't drift.
 *
 * Order of operations, deliberately:
 *   1. subtotal from the server-recomputed cart
 *   2. coupon discount, clamped to the subtotal
 *   3. shipping: the live quote the caller passes in (shipping-quote.ts),
 *      else computeShippingCents. Both test the free-shipping threshold
 *      against the PRE-discount subtotal, so a coupon can never push an order
 *      back under it. Testing it post-discount meant that on a $100–$104.99
 *      subtotal, applying $5 off lost free shipping and RAISED the total.
 *   4. FL tax on the DISCOUNTED subtotal, and never on shipping — a seller
 *      discount reduces taxable receipts
 */
export function computeOrderTotals(
  priced: PricedCart,
  couponCodeRaw: unknown,
  country?: string | null,
  state?: string | null,
  /** A live quote's price for the chosen option. Omitted: computeShippingCents. */
  quotedShippingCents?: number
): OrderTotals {
  const coupon = applyCoupon(couponCodeRaw, priced.subtotalCents);
  const discountedSubtotal = priced.subtotalCents - coupon.discountCents;
  const shippingCents =
    quotedShippingCents !== undefined && Number.isInteger(quotedShippingCents) && quotedShippingCents >= 0
      ? quotedShippingCents
      : computeShippingCents(priced.subtotalCents);
  const taxCents = computeTaxCents(discountedSubtotal, country, state);

  return {
    subtotalCents: priced.subtotalCents,
    discountCents: coupon.discountCents,
    couponCode: coupon.code,
    couponLabel: coupon.label,
    couponError: coupon.error,
    shippingCents,
    taxCents,
    totalCents: discountedSubtotal + shippingCents + taxCents,
  };
}
