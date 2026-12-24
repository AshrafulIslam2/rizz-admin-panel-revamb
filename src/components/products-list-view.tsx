"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CLIENT_API_BASE } from "@/lib/api-base";

export type ListProduct = {
  id: string;
  name: string;
  sku: string | null;
  category: string | null;
  live: boolean;
  image: string | null;
  price: number | null;
  production_price: number | null;
  stock: number;
  variants: number;
  /** Variants with their own price — they don't follow the product price. */
  own_price: number;
  /** Lowest / highest price customers see right now (campaigns included). */
  min_price: number | null;
  max_price: number | null;
};

const taka = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `৳${n.toLocaleString()}`);

/**
 * Products as a compact list: photo, name, price and production price, with
 * the two prices editable in place. Everything else is on the product page.
 */
export default function ProductsListView({ products }: { products: ListProduct[] }) {
  return (
    <div className="mt-5 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
      <table className="w-full text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
          <tr>{["Product", "Status", "Stock", "Price", "Production price", "Profit / pair", ""].map((h) => <th key={h} className="px-3 py-2.5 text-left">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {products.map((p) => <Row key={p.id} p={p} />)}
        </tbody>
      </table>
    </div>
  );
}

function Row({ p }: { p: ListProduct }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [price, setPrice] = useState(String(p.price ?? ""));
  const [cost, setCost] = useState(String(p.production_price ?? ""));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  // Fresh values after a save or the page's auto-refresh — unless mid-edit.
  useEffect(() => {
    if (editing) return;
    setPrice(String(p.price ?? ""));
    setCost(String(p.production_price ?? ""));
  }, [p.price, p.production_price, editing]);

  async function save() {
    setError(null);
    if (!(Number(price) > 0)) { setError("Price must be more than 0."); return; }
    if (cost !== "" && !(Number(cost) >= 0)) { setError("Invalid production price."); return; }
    setSaving(true);
    try {
      const r = await fetch(`${CLIENT_API_BASE}/products/${p.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ price: Number(price), ...(cost === "" ? {} : { production_price: Number(cost) }) }),
      });
      if (!r.ok) {
        const d = await r.json().catch(() => null);
        throw new Error(Array.isArray(d?.message) ? d.message.join(", ") : d?.message || `Error ${r.status}`);
      }
      setEditing(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
      router.refresh();
    } catch (e: any) {
      setError(e?.message ?? "Could not save.");
    } finally { setSaving(false); }
  }

  const profit = p.price !== null && p.production_price !== null ? p.price - p.production_price : null;
  const input = "w-24 rounded-lg border border-slate-200 px-2 py-1 text-sm outline-none focus:border-teal-400";

  return (
    <tr className={editing ? "bg-teal-50/40" : "hover:bg-slate-50"}>
      <td className="px-3 py-2">
        <Link href={`/products/${p.id}`} className="flex items-center gap-3">
          {p.image
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={p.image} alt={p.name} loading="lazy" className="h-11 w-11 shrink-0 rounded-lg border border-slate-200 object-cover" />
            : <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[8px] text-slate-400">No image</div>}
          <span className="min-w-0">
            <span className="block truncate font-medium text-slate-900 hover:underline">{p.name}</span>
            <span className="block truncate text-[11px] text-slate-400">{[p.sku, p.category].filter(Boolean).join(" · ") || "—"}</span>
          </span>
        </Link>
      </td>
      <td className="px-3 py-2">
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${p.live ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{p.live ? "Live" : "Draft"}</span>
      </td>
      <td className={`px-3 py-2 tabular-nums ${p.stock <= 0 ? "text-rose-600" : p.stock <= 6 ? "text-amber-700" : "text-slate-700"}`}>{p.stock}</td>
      <td className="px-3 py-2">
        {editing ? (
          <input className={input} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ""))} autoFocus />
        ) : (
          <>
            <span className="font-semibold tabular-nums">{taka(p.price)}</span>
            {p.min_price !== null && p.min_price !== p.price && (
              <span className="block text-[10px] text-slate-400">
                {p.min_price === p.max_price ? `now ${taka(p.min_price)}` : `${taka(p.min_price)}–${taka(p.max_price)}`}
              </span>
            )}
          </>
        )}
      </td>
      <td className="px-3 py-2">
        {editing
          ? <input className={input} inputMode="decimal" value={cost} placeholder="—" onChange={(e) => setCost(e.target.value.replace(/[^\d.]/g, ""))} />
          : <span className="tabular-nums text-slate-700">{taka(p.production_price)}</span>}
      </td>
      <td className={`px-3 py-2 tabular-nums ${profit === null ? "text-slate-300" : profit >= 0 ? "text-emerald-700" : "text-rose-600"}`}>{taka(profit)}</td>
      <td className="whitespace-nowrap px-3 py-2 text-right">
        {editing ? (
          <>
            <button onClick={save} disabled={saving} className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-500 disabled:opacity-50">{saving ? "Saving…" : "Save"}</button>
            <button onClick={() => { setEditing(false); setError(null); }} className="ml-2 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50">Cancel</button>
            {p.own_price > 0 && <p className="mt-1 text-[10px] text-amber-700">{p.own_price} variant(s) with their own price won&apos;t change</p>}
            {error && <p className="mt-1 text-[11px] text-rose-600">{error}</p>}
          </>
        ) : (
          <>
            {saved && <span className="mr-2 text-[11px] font-semibold text-emerald-700">Saved ✓</span>}
            <button onClick={() => setEditing(true)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Edit</button>
          </>
        )}
      </td>
    </tr>
  );
}
