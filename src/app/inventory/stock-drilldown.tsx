"use client";

import Link from "next/link";
import { variantImage, type ProductMediaLike } from "@/lib/product-image";
import { bdt, type StockProduct, type StockVariant } from "./stock-table";

/** Which summary card was clicked. */
export type StockMetric =
  | "physical" | "reserved" | "available" | "selling" | "production"
  | "lowProducts" | "lowVariants" | "outOfStock";

type MetricDef = {
  title: string;
  /** The number counted in each grid cell. */
  qty: (v: StockVariant) => number;
  /** Which products appear. */
  include: (p: StockProduct) => boolean;
  /** Cells worth drawing the eye to. */
  flag?: (v: StockVariant) => boolean;
  sort?: (a: StockProduct, b: StockProduct) => number;
  unit: string;
};

const sumBy = (p: StockProduct, f: (v: StockVariant) => number) => p.variants.reduce((t, v) => t + f(v), 0);

export const METRICS: Record<StockMetric, MetricDef> = {
  physical: {
    title: "Physical stock", unit: "pairs on the shelf",
    qty: (v) => v.stock_qty, include: (p) => p.totalQty > 0,
    sort: (a, b) => b.totalQty - a.totalQty,
  },
  reserved: {
    title: "Reserved stock", unit: "pairs held for online orders",
    qty: (v) => v.reserved_qty, include: (p) => p.totalReserved > 0,
    flag: (v) => v.reserved_qty > 0,
  },
  available: {
    title: "Available stock", unit: "pairs you can still sell",
    qty: (v) => v.available_qty, include: (p) => p.totalAvailable > 0,
    sort: (a, b) => b.totalAvailable - a.totalAvailable,
  },
  selling: {
    title: "Selling value", unit: "pairs, valued at selling price",
    qty: (v) => v.stock_qty, include: (p) => p.totalQty > 0,
    sort: (a, b) => b.totalValue - a.totalValue,
  },
  production: {
    title: "Production value", unit: "pairs, valued at production cost",
    qty: (v) => v.stock_qty, include: (p) => p.totalQty > 0,
    flag: (v) => v.cost_missing && v.stock_qty > 0,
    sort: (a, b) => b.totalCost - a.totalCost,
  },
  lowProducts: {
    title: "Low-stock products", unit: "pairs available",
    qty: (v) => v.available_qty, include: (p) => p.lowStockVariants > 0,
    flag: (v) => v.low_stock,
  },
  lowVariants: {
    title: "Low-stock variants", unit: "pairs available",
    qty: (v) => v.available_qty, include: (p) => p.lowStockVariants > 0,
    flag: (v) => v.low_stock,
  },
  outOfStock: {
    title: "Out-of-stock variants", unit: "pairs available",
    qty: (v) => v.available_qty, include: (p) => p.variants.some((v) => v.available_qty === 0),
    flag: (v) => v.available_qty === 0,
  },
};

const sizeOf = (v: StockVariant) => String(v.attributes?.size ?? "").trim() || "—";
const colorOf = (v: StockVariant) => String(v.attributes?.color ?? "").trim() || "—";

/** Sizes in shoe order: 36, 37 … 44, then anything that is not a number. */
function sortSizes(sizes: string[]) {
  return [...sizes].sort((a, b) => {
    const x = Number(a), y = Number(b);
    if (Number.isFinite(x) && Number.isFinite(y)) return x - y;
    if (Number.isFinite(x)) return -1;
    if (Number.isFinite(y)) return 1;
    return a.localeCompare(b);
  });
}

/** Colour × size grid for one product, with row and column totals. */
export function SizeColorGrid({
  product, media, qty, flag,
}: {
  product: StockProduct;
  media: ProductMediaLike[];
  qty: (v: StockVariant) => number;
  flag?: (v: StockVariant) => boolean;
}) {
  const sizes = sortSizes(Array.from(new Set(product.variants.map(sizeOf))));
  const colors: string[] = [];
  for (const v of product.variants) if (!colors.some((c) => c.toLowerCase() === colorOf(v).toLowerCase())) colors.push(colorOf(v));

  // Same size + colour on two rows is a data mistake; add them so nothing hides.
  const cell = new Map<string, { n: number; flagged: boolean }>();
  for (const v of product.variants) {
    const k = `${colorOf(v).toLowerCase()}|${sizeOf(v)}`;
    const prev = cell.get(k);
    cell.set(k, { n: (prev?.n ?? 0) + qty(v), flagged: (prev?.flagged ?? false) || !!flag?.(v) });
  }
  const colTotal = (s: string) => colors.reduce((t, c) => t + (cell.get(`${c.toLowerCase()}|${s}`)?.n ?? 0), 0);
  const rowTotal = (c: string) => sizes.reduce((t, s) => t + (cell.get(`${c.toLowerCase()}|${s}`)?.n ?? 0), 0);
  const grand = colors.reduce((t, c) => t + rowTotal(c), 0);

  return (
    <div className="overflow-x-auto">
      <table className="w-full whitespace-nowrap text-sm">
        <thead className="bg-slate-50 text-xs text-slate-500">
          <tr>
            <th className="px-3 py-2 text-left">Colour</th>
            {sizes.map((s) => <th key={s} className="px-3 py-2 text-center">{s}</th>)}
            <th className="px-3 py-2 text-center">Total</th>
          </tr>
        </thead>
        <tbody>
          {colors.map((c) => {
            const img = variantImage(media, c);
            return (
              <tr key={c} className="border-t border-slate-100">
                <td className="px-3 py-2">
                  <div className="flex items-center gap-2">
                    {img ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={img} alt={`${product.name} — ${c}`} className="h-9 w-9 rounded-md border border-slate-200 object-cover" loading="lazy" />
                    ) : (
                      <span className="flex h-9 w-9 items-center justify-center rounded-md border border-dashed border-rose-300 text-[8px] text-rose-500">no img</span>
                    )}
                    <span className="capitalize text-slate-800">{c}</span>
                  </div>
                </td>
                {sizes.map((s) => {
                  const x = cell.get(`${c.toLowerCase()}|${s}`);
                  return (
                    <td key={s} className={`px-3 py-2 text-center tabular-nums ${
                      !x ? "text-slate-300" : x.flagged ? "bg-amber-50 font-bold text-amber-800" : x.n === 0 ? "text-rose-500" : "text-slate-900"
                    }`}>
                      {x ? x.n : "—"}
                    </td>
                  );
                })}
                <td className="px-3 py-2 text-center font-bold tabular-nums text-slate-900">{rowTotal(c)}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot className="border-t-2 border-slate-200 bg-slate-50 text-xs font-bold text-slate-700">
          <tr>
            <td className="px-3 py-2">Size total</td>
            {sizes.map((s) => <td key={s} className="px-3 py-2 text-center tabular-nums">{colTotal(s)}</td>)}
            <td className="px-3 py-2 text-center tabular-nums text-teal-700">{grand}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/** What a summary card adds up, product by product, with photos. */
export default function StockDrilldown({
  metric, products, mediaById, onClose,
}: {
  metric: StockMetric;
  products: StockProduct[];
  mediaById: Record<string, ProductMediaLike[]>;
  onClose: () => void;
}) {
  const def = METRICS[metric];
  const list = products.filter(def.include);
  if (def.sort) list.sort(def.sort);
  const listTotal = list.reduce((t, p) => t + sumBy(p, def.qty), 0);
  const noImage = list.filter((p) => !variantImage(mediaById[p.id] ?? [], null)).length;

  return (
    <section className="space-y-3 rounded-2xl border-2 border-teal-500/60 bg-slate-900 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-white">{def.title}</h2>
          <p className="text-xs text-slate-400">
            {list.length} product{list.length === 1 ? "" : "s"} · <b className="text-white">{listTotal.toLocaleString()}</b> {def.unit}
            {noImage > 0 && <span className="ml-2 text-rose-300">· {noImage} without a photo</span>}
          </p>
        </div>
        <button onClick={onClose} className="rounded-lg bg-slate-700 px-3 py-1.5 text-xs text-white hover:bg-slate-600">Close ✕</button>
      </div>

      {list.length === 0 ? (
        <p className="rounded-xl bg-white p-6 text-center text-sm text-slate-500">Nothing to show for this card.</p>
      ) : (
        list.map((p) => {
          const media = mediaById[p.id] ?? [];
          const cover = variantImage(media, null);
          const count = sumBy(p, def.qty);
          return (
            <article key={p.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="flex flex-wrap items-center gap-4 p-4">
                {cover ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={cover} alt={p.name} className="h-20 w-20 rounded-lg border border-slate-200 object-cover" loading="lazy" />
                ) : (
                  <Link href={`/products/${p.id}`} className="flex h-20 w-20 items-center justify-center rounded-lg border-2 border-dashed border-rose-300 text-center text-[10px] font-semibold text-rose-600">
                    No photo — add one
                  </Link>
                )}
                <div className="min-w-0 flex-1">
                  <Link href={`/products/${p.id}`} className="font-semibold text-slate-900 hover:underline">{p.name}</Link>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {p.variants.length} variants · {p.totalQty} physical · {p.totalReserved} reserved · {p.totalAvailable} available
                  </p>
                  {metric === "selling" && <p className="text-xs text-slate-600">Selling value {bdt(p.totalValue)}</p>}
                  {metric === "production" && (
                    <p className="text-xs text-slate-600">
                      Production value {bdt(p.totalCost)}
                      {p.missingCostQty > 0 && <span className="text-amber-700"> · cost missing on {p.missingCostQty} pairs</span>}
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-3xl font-bold tabular-nums text-slate-900">{count}</p>
                  <p className="text-[10px] uppercase text-slate-500">{def.unit.split(",")[0]}</p>
                </div>
              </div>
              <div className="border-t border-slate-100">
                <SizeColorGrid product={p} media={media} qty={def.qty} flag={def.flag} />
              </div>
            </article>
          );
        })
      )}
    </section>
  );
}
