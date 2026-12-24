"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CLIENT_API_BASE } from "@/lib/api-base";
import { variantImage, type ProductMediaLike } from "@/lib/product-image";

const API = CLIENT_API_BASE;

// ── Types ───────────────────────────────────────────────────────────────────

type Line = {
  variant_id: string; product_id: string | null; product_name: string; label: string; sku: string | null;
  qty: number; cost: number; received_qty: number; returned_qty: number;
};
type PO = {
  id: string; po_number: string; status: "pending" | "partial" | "received" | "cancelled";
  supplier_id: string | null; supplier?: { id: string; name: string } | null; note: string | null;
  items: Line[]; created_at: string; received_at: string | null; cancel_reason?: string | null;
  units_ordered: number; units_received: number; units_returned: number; ordered_value: number; received_value: number;
};
type Supplier = { id: string; name: string; phone?: string | null };
type Balance = { id: string; name: string; phone: string | null; purchase_orders: number; open_orders: number; received_value: number; paid: number; due: number };
type Payment = { id: string; amount: number; method: string; note: string | null; paid_at: string; purchase_order_id: string | null };
type ApiVariant = { id: string; price: number; production_price: number | null; stock_qty: number; attributes?: { size?: string; color?: string } | null };
type ApiProduct = { id: string; name: string; production_price?: number | null; media?: ProductMediaLike[]; variants?: ApiVariant[] };

// ── Helpers ─────────────────────────────────────────────────────────────────

const taka = (n: number) => `৳${(Math.round((n || 0) * 100) / 100).toLocaleString()}`;
const day = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—");
const remaining = (l: Line) => Math.max(0, l.qty - l.received_qty);
const kept = (l: Line) => Math.max(0, l.received_qty - l.returned_qty);
const sizeNum = (s: string) => (Number.isFinite(Number(s)) ? Number(s) : 999);

const STATUS: Record<PO["status"], { text: string; cls: string }> = {
  pending: { text: "Waiting", cls: "border-amber-200 bg-amber-50 text-amber-800" },
  partial: { text: "Partly received", cls: "border-sky-200 bg-sky-50 text-sky-700" },
  received: { text: "Received", cls: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  cancelled: { text: "Cancelled", cls: "border-slate-200 bg-slate-100 text-slate-500" },
};

const field = "w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-400";
const lbl = "mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500";
const btn = "rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50";

async function call<T = any>(path: string, method = "GET", body?: unknown): Promise<T> {
  const r = await fetch(`${API}${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const d = await r.json().catch(() => null);
  if (!r.ok) throw new Error(Array.isArray(d?.message) ? d.message.join(", ") : d?.message || `Error ${r.status}`);
  return d as T;
}

// ── Page ────────────────────────────────────────────────────────────────────

/**
 * Purchase orders: pairs bought in from a supplier or our own factory.
 * Stock only changes when pairs arrive (Receive) or go back (Return).
 */
export default function PurchasesPage() {
  const [tab, setTab] = useState<"orders" | "suppliers">("orders");
  const [orders, setOrders] = useState<PO[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<ApiProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"" | PO["status"]>("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [editing, setEditing] = useState<PO | "new" | null>(null);
  const [receiving, setReceiving] = useState<PO | null>(null);
  const [returning, setReturning] = useState<PO | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [pos, sups] = await Promise.all([call<PO[]>("/purchase-orders"), call<Supplier[]>("/suppliers")]);
      setOrders(Array.isArray(pos) ? pos : []);
      setSuppliers(Array.isArray(sups) ? sups : []);
    } catch (e: any) {
      setMsg({ ok: false, text: e?.message ?? "Could not load purchase orders." });
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    load();
    call<ApiProduct[]>("/products").then((d) => setProducts(Array.isArray(d) ? d : [])).catch(() => {});
  }, [load]);

  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const imageFor = (productId: string | null, label?: string) => {
    const p = productId ? productById.get(productId) : undefined;
    return p ? variantImage(p.media ?? [], label?.split(" / ")[0] ?? null) : null;
  };

  function flash(ok: boolean, text: string) {
    setMsg({ ok, text });
    setTimeout(() => setMsg(null), 6000);
  }

  async function act(fn: () => Promise<unknown>, okText: string) {
    try { await fn(); flash(true, okText); await load(); } catch (e: any) { flash(false, e?.message ?? "Failed."); }
  }

  const shown = filter ? orders.filter((o) => o.status === filter) : orders;
  const counts = useMemo(() => {
    const c: Record<string, number> = { "": orders.length };
    for (const o of orders) c[o.status] = (c[o.status] ?? 0) + 1;
    return c;
  }, [orders]);

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="flex flex-wrap items-end justify-between gap-4 rounded-2xl bg-slate-950 px-6 py-5 text-white">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-teal-400">Retail &amp; Stock</p>
            <h1 className="mt-1 text-2xl font-semibold">Purchase Orders</h1>
            <p className="mt-1 text-sm text-slate-400">Pairs bought in from a supplier or the factory. Stock goes up only when they arrive.</p>
          </div>
          <button onClick={() => setEditing("new")} className="rounded-xl bg-teal-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-600">+ New purchase order</button>
        </header>

        {msg && (
          <div className={`rounded-xl border px-4 py-3 text-sm ${msg.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-800"}`}>{msg.text}</div>
        )}

        <div className="flex gap-2">
          {([["orders", "Purchase orders"], ["suppliers", "Supplier balances"]] as const).map(([k, t]) => (
            <button key={k} onClick={() => setTab(k)} className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === k ? "bg-slate-900 text-white" : "bg-white text-slate-600 hover:bg-slate-100"}`}>{t}</button>
          ))}
        </div>

        {tab === "orders" ? (
          <>
            <div className="flex flex-wrap gap-1.5">
              {([["", "All"], ["pending", "Waiting"], ["partial", "Partly received"], ["received", "Received"], ["cancelled", "Cancelled"]] as const).map(([k, t]) => (
                <button key={k} onClick={() => setFilter(k)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${filter === k ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600"}`}>
                  {t} {counts[k] ? <span className="opacity-60">{counts[k]}</span> : null}
                </button>
              ))}
            </div>

            {loading && orders.length === 0 ? (
              <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-20 animate-pulse rounded-2xl bg-slate-100" />)}</div>
            ) : shown.length === 0 ? (
              <p className="rounded-2xl border border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-500">No purchase orders here.</p>
            ) : (
              <div className="space-y-3">
                {shown.map((po) => {
                  const open = expanded === po.id;
                  const untouched = po.items.every((l) => l.received_qty === 0 && l.returned_qty === 0);
                  const canCancel = po.status !== "cancelled" && po.items.every((l) => kept(l) === 0);
                  const canReturn = po.items.some((l) => kept(l) > 0);
                  const firstImg = po.items.map((l) => imageFor(l.product_id, l.label)).find(Boolean);
                  return (
                    <article key={po.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                      <div className="flex flex-wrap items-center gap-4 p-4">
                        {firstImg ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={firstImg} alt="" className="h-14 w-14 rounded-lg border border-slate-200 object-cover" />
                        ) : <div className="h-14 w-14 rounded-lg bg-slate-100" />}
                        <button type="button" onClick={() => setExpanded(open ? null : po.id)} className="min-w-0 flex-1 text-left">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-bold text-slate-900">{po.po_number}</span>
                            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${STATUS[po.status].cls}`}>{STATUS[po.status].text}</span>
                            <span className="text-sm text-slate-600">{po.supplier?.name ?? "No supplier"}</span>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {day(po.created_at)} · {Array.from(new Set(po.items.map((l) => l.product_name))).join(", ") || "—"}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            <b className="text-slate-800">{po.units_received}</b> of {po.units_ordered} pairs received
                            {po.units_returned > 0 && <> · {po.units_returned} returned</>} · ordered {taka(po.ordered_value)} · received {taka(po.received_value)}
                          </p>
                        </button>
                        <div className="flex flex-wrap gap-2">
                          {(po.status === "pending" || po.status === "partial") && (
                            <button onClick={() => setReceiving(po)} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500">Receive</button>
                          )}
                          {canReturn && <button onClick={() => setReturning(po)} className={btn}>Return</button>}
                          {untouched && po.status !== "cancelled" && <button onClick={() => setEditing(po)} className={btn}>Edit</button>}
                          {canCancel && !untouched && (
                            <button onClick={() => { const r = prompt("Why is this PO cancelled?"); if (r !== null) act(() => call(`/purchase-orders/${po.id}/cancel`, "POST", { reason: r }), `${po.po_number} cancelled.`); }} className={btn}>Cancel</button>
                          )}
                          {untouched && (
                            <button onClick={() => { if (confirm(`Delete ${po.po_number}? Nothing has arrived on it yet.`)) act(() => call(`/purchase-orders/${po.id}`, "DELETE"), `${po.po_number} deleted.`); }}
                              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100">Delete</button>
                          )}
                        </div>
                      </div>
                      {open && (
                        <div className="border-t border-slate-100">
                          {po.note && <p className="px-4 pt-3 text-xs text-slate-600">Note: {po.note}</p>}
                          {po.cancel_reason && <p className="px-4 pt-1 text-xs text-slate-500">Cancelled: {po.cancel_reason}</p>}
                          <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                                <tr>{["Item", "Ordered", "Received", "Returned", "Still due", "Cost / pair", "Value kept"].map((h) => <th key={h} className="px-4 py-2 text-left">{h}</th>)}</tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {po.items.map((l, i) => {
                                  const img = imageFor(l.product_id, l.label);
                                  return (
                                    <tr key={i}>
                                      <td className="px-4 py-2">
                                        <div className="flex items-center gap-2">
                                          {/* eslint-disable-next-line @next/next/no-img-element */}
                                          {img ? <img src={img} alt="" className="h-9 w-9 rounded-md object-cover" /> : <div className="h-9 w-9 rounded-md bg-slate-100" />}
                                          <div>
                                            <p className="text-slate-900">{l.product_name || l.variant_id}</p>
                                            <p className="text-[11px] text-slate-500">{l.label}{l.sku ? ` · ${l.sku}` : ""}</p>
                                          </div>
                                        </div>
                                      </td>
                                      <td className="px-4 py-2 tabular-nums">{l.qty}</td>
                                      <td className="px-4 py-2 tabular-nums text-emerald-700">{l.received_qty}</td>
                                      <td className="px-4 py-2 tabular-nums text-rose-600">{l.returned_qty || "—"}</td>
                                      <td className="px-4 py-2 tabular-nums">{po.status === "cancelled" ? "—" : remaining(l)}</td>
                                      <td className="px-4 py-2 tabular-nums">{taka(l.cost)}</td>
                                      <td className="px-4 py-2 tabular-nums font-semibold">{taka(kept(l) * l.cost)}</td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          <SupplierBalances orders={orders} onChanged={load} flash={flash} />
        )}
      </div>

      {editing && (
        <PoForm
          po={editing === "new" ? null : editing}
          suppliers={suppliers}
          products={products}
          onClose={() => setEditing(null)}
          onSaved={(text) => { setEditing(null); flash(true, text); load(); }}
        />
      )}
      {receiving && (
        <QtyDialog
          po={receiving}
          mode="receive"
          onClose={() => setReceiving(null)}
          onDone={(text) => { setReceiving(null); flash(true, text); load(); }}
        />
      )}
      {returning && (
        <QtyDialog
          po={returning}
          mode="return"
          onClose={() => setReturning(null)}
          onDone={(text) => { setReturning(null); flash(true, text); load(); }}
        />
      )}
    </div>
  );
}

// ── New / edit PO: pick products, fill a colour × size grid ─────────────────

type Block = { product: ApiProduct; cost: string; qty: Record<string, string> };

function PoForm({ po, suppliers, products, onClose, onSaved }: {
  po: PO | null; suppliers: Supplier[]; products: ApiProduct[];
  onClose: () => void; onSaved: (text: string) => void;
}) {
  const [supplierId, setSupplierId] = useState(po?.supplier_id ?? "");
  const [note, setNote] = useState(po?.note ?? "");
  const [search, setSearch] = useState("");
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Editing: rebuild the grids from the PO's lines.
  useEffect(() => {
    if (!po || !products.length) return;
    const byProduct = new Map<string, Block>();
    for (const l of po.items) {
      const p = products.find((x) => x.id === l.product_id) ?? products.find((x) => x.variants?.some((v) => v.id === l.variant_id));
      if (!p) continue;
      const b = byProduct.get(p.id) ?? { product: p, cost: String(l.cost), qty: {} };
      b.qty[l.variant_id] = String(l.qty);
      byProduct.set(p.id, b);
    }
    setBlocks(Array.from(byProduct.values()));
  }, [po, products]);

  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return products.filter((p) => p.name.toLowerCase().includes(q) && !blocks.some((b) => b.product.id === p.id)).slice(0, 8);
  }, [search, products, blocks]);

  function addProduct(p: ApiProduct) {
    const cost = p.production_price ?? p.variants?.find((v) => v.production_price != null)?.production_price ?? "";
    setBlocks((bs) => [...bs, { product: p, cost: String(cost ?? ""), qty: {} }]);
    setSearch("");
  }

  const lines = blocks.flatMap((b) =>
    Object.entries(b.qty)
      .filter(([, q]) => Number(q) > 0)
      .map(([variant_id, q]) => ({ variant_id, qty: Math.floor(Number(q)), cost: Number(b.cost) || 0 })),
  );
  const pairs = lines.reduce((t, l) => t + l.qty, 0);
  const value = lines.reduce((t, l) => t + l.qty * l.cost, 0);

  async function save() {
    setError(null);
    if (!lines.length) { setError("Enter at least one quantity."); return; }
    setSaving(true);
    try {
      const body = { supplier_id: supplierId || null, note, lines };
      const saved = po ? await call<PO>(`/purchase-orders/${po.id}`, "PATCH", body) : await call<PO>("/purchase-orders", "POST", body);
      onSaved(`${saved.po_number} ${po ? "updated" : "created"} — ${pairs} pairs, ${taka(value)}. Press Receive when they arrive.`);
    } catch (e: any) {
      setError(e?.message ?? "Could not save.");
    } finally { setSaving(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
      <aside className="h-full w-full max-w-4xl overflow-y-auto bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
          <p className="text-lg font-semibold text-slate-900">{po ? `Edit ${po.po_number}` : "New purchase order"}</p>
          <button onClick={onClose} className={btn}>Close ✕</button>
        </div>

        <div className="space-y-5 p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              <span className={lbl}>Supplier</span>
              <select className={field} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                <option value="">No supplier (e.g. our own factory)</option>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <Link href="/suppliers" className="mt-1 inline-block text-[11px] font-semibold text-teal-700 hover:underline">Add or edit suppliers →</Link>
            </label>
            <label>
              <span className={lbl}>Note</span>
              <input className={field} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Eid batch, invoice #123" />
            </label>
          </div>

          <div>
            <span className={lbl}>Add a product</span>
            <input className={field} value={search} onChange={(e) => setSearch(e.target.value)} placeholder={products.length ? "Search product name…" : "Loading products…"} />
            {matches.length > 0 && (
              <div className="mt-1 divide-y divide-slate-100 rounded-xl border border-slate-200">
                {matches.map((p) => {
                  const img = variantImage(p.media ?? [], null);
                  return (
                    <button key={p.id} type="button" onClick={() => addProduct(p)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-slate-50">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {img ? <img src={img} alt="" className="h-10 w-10 rounded-md object-cover" /> : <div className="h-10 w-10 rounded-md bg-slate-100" />}
                      <span className="flex-1 text-sm text-slate-800">{p.name}</span>
                      <span className="text-xs text-slate-400">{p.variants?.length ?? 0} variants</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {blocks.map((b, bi) => {
            const variants = b.product.variants ?? [];
            const sizes = Array.from(new Set(variants.map((v) => String(v.attributes?.size ?? "")))).sort((x, y) => sizeNum(x) - sizeNum(y) || x.localeCompare(y));
            const colors = Array.from(new Set(variants.map((v) => String(v.attributes?.color ?? ""))));
            const find = (c: string, s: string) => variants.find((v) => String(v.attributes?.color ?? "") === c && String(v.attributes?.size ?? "") === s);
            const setQty = (id: string, val: string) =>
              setBlocks((bs) => bs.map((x, i) => (i === bi ? { ...x, qty: { ...x.qty, [id]: val.replace(/\D/g, "") } } : x)));
            const blockPairs = Object.values(b.qty).reduce((t, q) => t + (Number(q) || 0), 0);
            const img = variantImage(b.product.media ?? [], null);
            return (
              <section key={b.product.id} className="rounded-2xl border border-slate-200">
                <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {img ? <img src={img} alt="" className="h-12 w-12 rounded-lg object-cover" /> : <div className="h-12 w-12 rounded-lg bg-slate-100" />}
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900">{b.product.name}</p>
                    <p className="text-xs text-slate-500">{blockPairs} pair(s) · {taka(blockPairs * (Number(b.cost) || 0))}</p>
                  </div>
                  <label className="w-36">
                    <span className={lbl}>Cost / pair (৳)</span>
                    <input className={field} inputMode="decimal" value={b.cost}
                      onChange={(e) => setBlocks((bs) => bs.map((x, i) => (i === bi ? { ...x, cost: e.target.value.replace(/[^\d.]/g, "") } : x)))} />
                  </label>
                  <button type="button" onClick={() => {
                    const n = prompt("Same quantity for every size/colour of this product:", "2");
                    if (n === null || !(Number(n) >= 0)) return;
                    setBlocks((bs) => bs.map((x, i) => (i === bi ? { ...x, qty: Object.fromEntries(variants.map((v) => [v.id, String(Math.floor(Number(n)))])) } : x)));
                  }} className={btn}>Fill all</button>
                  <button type="button" onClick={() => setBlocks((bs) => bs.filter((_, i) => i !== bi))} className="text-xs font-semibold text-rose-600 hover:underline">Remove</button>
                </div>
                {variants.length === 0 ? (
                  <p className="p-4 text-sm text-slate-500">This product has no variants yet. <Link href={`/products/${b.product.id}`} className="text-teal-700 underline">Add them first</Link>.</p>
                ) : (
                  <div className="overflow-x-auto p-3">
                    <table className="text-sm">
                      <thead>
                        <tr>
                          <th className="px-2 py-1 text-left text-[11px] uppercase text-slate-500">Colour</th>
                          {sizes.map((s) => <th key={s} className="px-2 py-1 text-center text-[11px] uppercase text-slate-500">{s || "—"}</th>)}
                        </tr>
                      </thead>
                      <tbody>
                        {colors.map((c) => (
                          <tr key={c}>
                            <td className="whitespace-nowrap px-2 py-1 capitalize text-slate-700">{c || "—"}</td>
                            {sizes.map((s) => {
                              const v = find(c, s);
                              return (
                                <td key={s} className="px-1 py-1">
                                  {v ? (
                                    <input inputMode="numeric" value={b.qty[v.id] ?? ""} onChange={(e) => setQty(v.id, e.target.value)}
                                      placeholder="0" title={`In stock now: ${v.stock_qty}`}
                                      className="w-14 rounded-lg border border-slate-200 px-2 py-1 text-center text-sm outline-none focus:border-teal-400" />
                                  ) : <span className="block w-14 text-center text-slate-300">—</span>}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            );
          })}

          {blocks.length === 0 && <p className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-400">Search and add a product above.</p>}

          <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-slate-200 bg-white py-4">
            <p className="text-sm text-slate-700"><b>{pairs}</b> pairs · <b>{taka(value)}</b></p>
            {error && <p className="text-sm text-rose-600">{error}</p>}
            <button onClick={save} disabled={saving} className="ml-auto rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-500 disabled:opacity-50">
              {saving ? "Saving…" : po ? "Save changes" : "Create purchase order"}
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}

// ── Receive / return: how many pairs per line ───────────────────────────────

function QtyDialog({ po, mode, onClose, onDone }: {
  po: PO; mode: "receive" | "return"; onClose: () => void; onDone: (text: string) => void;
}) {
  const limit = (l: Line) => (mode === "receive" ? remaining(l) : kept(l));
  const [qty, setQty] = useState<Record<number, string>>(() =>
    Object.fromEntries(po.items.map((l, i) => [i, mode === "receive" ? String(remaining(l)) : ""])),
  );
  const [updateCosts, setUpdateCosts] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lines = Object.entries(qty).map(([i, q]) => ({ index: Number(i), qty: Math.floor(Number(q) || 0) })).filter((l) => l.qty > 0);
  const total = lines.reduce((t, l) => t + l.qty, 0);

  async function submit() {
    setError(null);
    if (!lines.length) { setError("Enter how many pairs."); return; }
    setBusy(true);
    try {
      if (mode === "receive") {
        await call(`/purchase-orders/${po.id}/receive`, "POST", { lines, update_costs: updateCosts });
        onDone(`${total} pair(s) added to stock from ${po.po_number}.`);
      } else {
        await call(`/purchase-orders/${po.id}/return`, "POST", { lines, note });
        onDone(`${total} pair(s) returned to supplier from ${po.po_number} and taken out of stock.`);
      }
    } catch (e: any) {
      setError(e?.message ?? "Failed.");
    } finally { setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <p className="text-lg font-semibold text-slate-900">{mode === "receive" ? `Receive ${po.po_number}` : `Return to supplier — ${po.po_number}`}</p>
        <p className="mt-1 text-xs text-slate-500">
          {mode === "receive"
            ? "Enter how many pairs actually arrived. They are added to stock now; anything not entered stays due."
            : "Pairs that go back are taken out of stock and off what you owe the supplier."}
        </p>
        <table className="mt-4 w-full text-sm">
          <thead className="text-[11px] uppercase text-slate-500">
            <tr><th className="py-1 text-left">Item</th><th className="py-1 text-right">{mode === "receive" ? "Still due" : "Can return"}</th><th className="py-1 text-right">Pairs</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {po.items.map((l, i) => limit(l) > 0 && (
              <tr key={i}>
                <td className="py-2">{l.product_name} <span className="text-slate-500">· {l.label}</span></td>
                <td className="py-2 text-right tabular-nums text-slate-500">{limit(l)}</td>
                <td className="py-2 text-right">
                  <input inputMode="numeric" value={qty[i] ?? ""} onChange={(e) => setQty((q) => ({ ...q, [i]: e.target.value.replace(/\D/g, "") }))}
                    className="w-20 rounded-lg border border-slate-200 px-2 py-1 text-right text-sm outline-none focus:border-teal-400" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {mode === "receive" ? (
          <label className="mt-4 flex items-start gap-2 text-sm text-slate-700">
            <input type="checkbox" className="mt-0.5" checked={updateCosts} onChange={(e) => setUpdateCosts(e.target.checked)} />
            <span>Also set these variants&apos; production cost to this PO&apos;s cost per pair <span className="text-xs text-slate-400">(recorded in the product&apos;s price history)</span></span>
          </label>
        ) : (
          <label className="mt-4 block"><span className={lbl}>Reason</span><input className={field} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. stitching fault" /></label>
        )}
        {error && <p className="mt-3 text-sm text-rose-600">{error}</p>}
        <div className="mt-4 flex gap-2">
          <button onClick={submit} disabled={busy}
            className={`rounded-xl px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${mode === "receive" ? "bg-emerald-600 hover:bg-emerald-500" : "bg-rose-600 hover:bg-rose-500"}`}>
            {busy ? "Working…" : mode === "receive" ? `Add ${total} pair(s) to stock` : `Return ${total} pair(s)`}
          </button>
          <button onClick={onClose} className={btn}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

// ── Supplier balances & payments ────────────────────────────────────────────

function SupplierBalances({ orders, onChanged, flash }: { orders: PO[]; onChanged: () => void; flash: (ok: boolean, t: string) => void }) {
  const [rows, setRows] = useState<Balance[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [ledger, setLedger] = useState<{ payments: Payment[]; received_value: number; paid: number; due: number } | null>(null);
  const [pay, setPay] = useState({ amount: "", method: "cash", note: "", purchase_order_id: "", paid_at: "" });
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    call<Balance[]>("/purchase-orders/supplier-balances").then(setRows).catch(() => setRows([]));
  }, []);
  useEffect(() => { load(); }, [load, orders]);

  useEffect(() => {
    if (!open) { setLedger(null); return; }
    call(`/purchase-orders/supplier-balances/${open}`).then(setLedger).catch(() => setLedger(null));
  }, [open, rows]);

  async function addPayment() {
    if (!open) return;
    setBusy(true);
    try {
      await call("/purchase-orders/supplier-payments", "POST", {
        supplier_id: open,
        amount: Number(pay.amount),
        method: pay.method,
        note: pay.note || undefined,
        purchase_order_id: pay.purchase_order_id || undefined,
        paid_at: pay.paid_at ? new Date(pay.paid_at).toISOString() : undefined,
      });
      flash(true, `Payment of ${taka(Number(pay.amount))} recorded.`);
      setPay({ amount: "", method: "cash", note: "", purchase_order_id: "", paid_at: "" });
      load(); onChanged();
    } catch (e: any) {
      flash(false, e?.message ?? "Could not record payment.");
    } finally { setBusy(false); }
  }

  const totalDue = rows.reduce((t, r) => t + Math.max(0, r.due), 0);
  const supplierPOs = orders.filter((o) => o.supplier_id === open);

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">
        Due = value of pairs received and kept − payments. Total due to all suppliers: <b className="text-slate-900">{taka(totalDue)}</b>
      </p>
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
            <tr>{["Supplier", "POs", "Received", "Paid", "Due", ""].map((h) => <th key={h} className="px-4 py-3 text-left">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">No suppliers yet. <Link href="/suppliers" className="text-teal-700 underline">Add one</Link>.</td></tr>}
            {rows.map((r) => (
              <tr key={r.id} className={open === r.id ? "bg-teal-50/40" : ""}>
                <td className="px-4 py-3"><p className="font-semibold text-slate-900">{r.name}</p>{r.phone && <p className="text-xs text-slate-500">{r.phone}</p>}</td>
                <td className="px-4 py-3 text-xs text-slate-600">{r.purchase_orders}{r.open_orders ? ` · ${r.open_orders} open` : ""}</td>
                <td className="px-4 py-3 tabular-nums">{taka(r.received_value)}</td>
                <td className="px-4 py-3 tabular-nums text-emerald-700">{taka(r.paid)}</td>
                <td className={`px-4 py-3 font-semibold tabular-nums ${r.due > 0 ? "text-amber-700" : r.due < 0 ? "text-sky-700" : "text-slate-500"}`}>
                  {r.due < 0 ? `${taka(-r.due)} advance` : taka(r.due)}
                </td>
                <td className="px-4 py-3"><button onClick={() => setOpen(open === r.id ? null : r.id)} className={btn}>{open === r.id ? "Close" : "Payments"}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {open && (
        <div className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 lg:grid-cols-2">
          <div className="space-y-3">
            <p className="text-sm font-semibold text-slate-900">Record a payment</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label><span className={lbl}>Amount (৳)</span><input className={field} inputMode="decimal" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value.replace(/[^\d.]/g, "") })} /></label>
              <label><span className={lbl}>Method</span>
                <select className={field} value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>
                  {["cash", "bank", "bkash", "nagad", "other"].map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </label>
              <label><span className={lbl}>For PO (optional)</span>
                <select className={field} value={pay.purchase_order_id} onChange={(e) => setPay({ ...pay, purchase_order_id: e.target.value })}>
                  <option value="">—</option>
                  {supplierPOs.map((p) => <option key={p.id} value={p.id}>{p.po_number}</option>)}
                </select>
              </label>
              <label><span className={lbl}>Date</span><input type="date" className={field} value={pay.paid_at} onChange={(e) => setPay({ ...pay, paid_at: e.target.value })} /></label>
            </div>
            <label className="block"><span className={lbl}>Note</span><input className={field} value={pay.note} onChange={(e) => setPay({ ...pay, note: e.target.value })} /></label>
            <button onClick={addPayment} disabled={busy || !(Number(pay.amount) > 0)} className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-500 disabled:opacity-50">
              {busy ? "Saving…" : "Record payment"}
            </button>
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900">Payments</p>
            {ledger && (
              <p className="mt-1 text-xs text-slate-500">Received {taka(ledger.received_value)} · paid {taka(ledger.paid)} · due <b className="text-slate-800">{taka(ledger.due)}</b></p>
            )}
            <ul className="mt-2 max-h-72 divide-y divide-slate-100 overflow-y-auto">
              {(ledger?.payments ?? []).map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-2 text-sm">
                  <span className="flex-1">
                    <b className="tabular-nums">{taka(p.amount)}</b> <span className="text-xs text-slate-500">· {p.method} · {day(p.paid_at)}</span>
                    {p.note && <span className="block text-[11px] text-slate-400">{p.note}</span>}
                  </span>
                  <button onClick={async () => {
                    if (!confirm("Delete this payment? Only for one entered by mistake.")) return;
                    try { await call(`/purchase-orders/supplier-payments/${p.id}`, "DELETE"); load(); } catch (e: any) { flash(false, e?.message ?? "Failed."); }
                  }} className="text-[11px] text-rose-600 hover:underline">Delete</button>
                </li>
              ))}
              {ledger && ledger.payments.length === 0 && <li className="py-4 text-center text-xs text-slate-400">No payments yet.</li>}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
