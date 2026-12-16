/**
 * "Generate sizes 40–44 from size 39".
 *
 * The admin adds one size-39 row per colour with its stock; this works out
 * the rest of the size run for every colour. Prices follow the product's
 * Regular / Production Price — unless that colour's size-39 row has its own,
 * in which case the new sizes get the same own price. Pure, so the rules can
 * be tested without the page.
 */

export const BASE_SIZE = "39";
export const GENERATED_SIZES = ["40", "41", "42", "43", "44"];

export type VariantLike = {
  id?: string;
  price?: unknown;
  production_price?: unknown;
  price_override?: boolean | null;
  cost_override?: boolean | null;
  stock_qty?: unknown;
  attributes?: { size?: unknown; color?: unknown } | null;
  size?: unknown;
  color?: unknown;
};

export type NewVariant = {
  size: string;
  color: string;
  /** null = follow the product's Regular Price. */
  price: number | null;
  /** null = follow the product's Production Price. */
  production_price: number | null;
  stock_qty: number;
};

export type SizePlan = {
  toCreate: NewVariant[];
  /** Colours with a size-39 row that is complete. */
  readyColors: string[];
  /** Colours left out, and why — shown to the admin. */
  skipped: { color: string; reason: string }[];
  /** Size/colour pairs that already exist and are left alone. */
  alreadyThere: number;
};

const sizeOf = (v: VariantLike) => String(v.attributes?.size ?? v.size ?? "").trim();
const colorOf = (v: VariantLike) => String(v.attributes?.color ?? v.color ?? "").trim();
const key = (size: string, color: string) => `${size}|${color.toLowerCase()}`;
const num = (v: unknown) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/**
 * @param dirtyIds variants with unsaved edits on screen — their saved values
 *                 are stale, so a colour whose size-39 row is unsaved waits.
 */
export function planSizeVariants(
  variants: VariantLike[],
  dirtyIds: string[] = [],
  sizes: string[] = GENERATED_SIZES,
): SizePlan {
  const existing = new Set(variants.map((v) => key(sizeOf(v), colorOf(v))));
  const dirty = new Set(dirtyIds);

  // First size-39 row per colour (colour compared case-insensitively).
  const baseByColor = new Map<string, VariantLike>();
  for (const v of variants) {
    if (sizeOf(v) !== BASE_SIZE || !colorOf(v)) continue;
    const c = colorOf(v).toLowerCase();
    if (!baseByColor.has(c)) baseByColor.set(c, v);
  }

  const plan: SizePlan = { toCreate: [], readyColors: [], skipped: [], alreadyThere: 0 };

  // Colours used on other sizes but never given a size-39 row.
  const seenColors = new Map<string, string>();
  for (const v of variants) if (colorOf(v)) seenColors.set(colorOf(v).toLowerCase(), colorOf(v));
  for (const [c, name] of seenColors) {
    if (!baseByColor.has(c)) plan.skipped.push({ color: name, reason: `no size ${BASE_SIZE} row` });
  }

  for (const base of baseByColor.values()) {
    const color = colorOf(base);
    const price = num(base.price);
    const stock = num(base.stock_qty);

    if (base.id && dirty.has(base.id)) { plan.skipped.push({ color, reason: `save the size ${BASE_SIZE} row first` }); continue; }
    if (!price || price <= 0) { plan.skipped.push({ color, reason: `size ${BASE_SIZE} has no price` }); continue; }
    if (!stock || stock <= 0) { plan.skipped.push({ color, reason: `size ${BASE_SIZE} has no stock` }); continue; }

    plan.readyColors.push(color);
    for (const size of sizes) {
      if (existing.has(key(size, color))) { plan.alreadyThere++; continue; }
      plan.toCreate.push({
        size,
        color,
        price: base.price_override ? price : null,
        production_price: base.cost_override ? num(base.production_price) : null,
        stock_qty: Math.floor(stock),
      });
    }
  }
  return plan;
}
