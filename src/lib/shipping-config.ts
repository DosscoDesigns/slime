/**
 * Shipping weights, boxes and checkout options: the table to edit when a real
 * scale reading replaces an estimate. Client-safe, holds no secrets.
 *
 * Everything is in OUNCES, packed and ready to ship (pouches, instructions,
 * bag), EXCLUDING the box. The box's own weight is added once per parcel.
 *
 * Where each number came from:
 *   - 2026-12-02, weighed by Jason (Silva order: 20G + mixer + 10 goggles +
 *     12 sprayers, all 12 confirmed in the box, 4 lb 3 oz = 67 oz in an 18x14x3 box):
 *       - 20G kit in its package: 11.4 oz. One pouch is ~68-74 g (~2.5 oz).
 *       - Mixer paddle: 9 oz.
 *       - Goggles: 10 wrapped in paper = 9.5 oz (0.95 oz each).
 *       - Sprayers: 6 = 13 oz (one alone is 2 oz), so ~2.17 oz each packed.
 *       - So the 18x14x3 box with its paper and tape is ~11.1 oz
 *         (67 - 11.4 - 9 - 9.5 - 26).
 *   - 40G / 80G kits: from the 20G weighing. 2.5 oz per pouch plus 1.4 oz of
 *     overhead (instructions, outer bag), so 8 pouches = 21.4 and
 *     16 = 41.4. 40G was weighed at ~20 oz in Sept 2026 with older pouches.
 *     Weigh one of each and replace these.
 */

export const KIT_CONTENTS_OZ: Record<number, number> = {
  20: 11.4,
  40: 21.4,
  80: 41.4,
};

export const ADDON_OZ: Record<string, number> = {
  mixer: 9,
  goggles: 0.95,
  sprayers: 2.17,
};

export interface Box {
  id: string;
  lengthIn: number;
  widthIn: number;
  heightIn: number;
  /** The empty box's own weight, in ounces. */
  weightOz: number;
}

/**
 * The box used today (2026-11-25, 10x8x5). Fits any one kit, up to an 80G's
 * 16 pouches, but not the accessories.
 */
export const KIT_BOX: Box = { id: "kit", lengthIn: 10, widthIn: 8, heightIn: 5, weightOz: 5 };

/**
 * Box for any order with add-ons, or more pouches than KIT_BOX holds. The
 * size is the one used for the 2026-11-21 accessories order. Its weight is an
 * estimate for corrugated cardboard of that size.
 *
 * Cost warning: at 24x13x6 (1.08 cu ft) UPS bills ~13.5 lb dimensional weight
 * however light the contents. That made it $16.60 to Pittsburgh against $8.40
 * for the kit box. A smaller accessories box is the biggest shipping saving
 * available.
 */
export const ACCESSORY_BOX: Box = { id: "accessory", lengthIn: 24, widthIn: 13, heightIn: 6, weightOz: 16 };

/**
 * The 18x14x3 box the 2026-12-02 Silva order shipped in (20G + mixer +
 * 10 goggles + 12 sprayers). Its weight is measured: the order's total minus
 * its weighed contents, so it includes paper fill and tape.
 *
 * NOT used by checkout yet. Its capacity limit isn't known (it won't hold an
 * 80G with add-ons), and Jason is choosing between 18x12x3 and 18x12x4. At
 * UPS's 139 divisor it bills a 6 lb minimum against 14 lb for ACCESSORY_BOX.
 */
export const BOX_18X14X3: Box = { id: "18x14x3", lengthIn: 18, widthIn: 14, heightIn: 3, weightOz: 11.1 };

/**
 * The add-on box from here on (Jason, 2026-12-02: buying 18x12x3; 18x14x3 is
 * the stock on hand). 18" is set by the mixer paddle and the sprayers, which
 * are the same length. Weight is ESTIMATED: BOX_18X14X3 scaled by surface
 * area (612 vs 696 sq in). Weigh an empty one, with its usual paper, and
 * replace it.
 *
 * UPS (divisor 139) bills at least 5 lb for this box. Avoid deep boxes at this
 * length: 18x12x4 bills at least 7 lb and 18x8x8 at least 9 lb. USPS charges
 * no dim weight on any of them (all under 1 cu ft).
 *
 * Checkout packs one kit (any size or color mix) plus add-ons up to
 * ADDON_BOX_MAX in this box; bigger carts go in ACCESSORY_BOX.
 */
export const BOX_18X12X3: Box = { id: "18x12x3", lengthIn: 18, widthIn: 12, heightIn: 3, weightOz: 9.8 };

/** Most of each add-on BOX_18X12X3 holds alongside one kit (Jason, 2026-12-02). */
export const ADDON_BOX_MAX: Record<string, number> = {
  sprayers: 12,
  mixer: 1,
  goggles: 16,
};

/** Most pouches KIT_BOX holds (one 80G kit). */
export const KIT_BOX_MAX_POUCHES = 16;

/** 1 pouch ≈ 5 gallons, so 20/40/80G = 4/8/16 pouches. */
export const POUCHES_PER_GALLON = 1 / 5;

/** Added on top of the carrier's rate: box, label ($0.05 at Shippo) and packing material. */
export const HANDLING_CENTS = 150;

/** Charged when Shippo can't quote (down, slow, or a bad address). */
export const SHIPPING_FALLBACK_CENTS = 799;

/**
 * The services a customer can choose, in display order. The first is the
 * default and the one made free over the threshold. It is a GROUP: whichever
 * of its tokens is cheaper for the address wins. UPS Ground and UPS Ground
 * Saver often tie, and Ground Saver sometimes beats Ground on heavy boxes.
 *
 * A service the carrier doesn't quote for an address is just left out.
 */
export interface ServiceOption {
  id: string;
  label: string;
  tokens: string[];
}

export const SERVICE_OPTIONS: ServiceOption[] = [
  { id: "ups-ground", label: "UPS Ground", tokens: ["ups_ground_saver", "ups_ground"] },
  { id: "usps-ground", label: "USPS Ground Advantage", tokens: ["usps_ground_advantage"] },
  { id: "usps-priority", label: "USPS Priority Mail", tokens: ["usps_priority"] },
  { id: "ups-2day", label: "UPS 2nd Day Air", tokens: ["ups_second_day_air"] },
];

export const DEFAULT_SERVICE_ID = SERVICE_OPTIONS[0].id;
