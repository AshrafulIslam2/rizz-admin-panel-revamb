"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { variantImage, type ProductMediaLike } from "@/lib/product-image";
import {
  API, METHODS, METHOD_LABEL, WClient, WInvoice, WLine, btn, call, dozenText, field, lbl, taka, toDhakaInput, todayDhaka,
} from "@/lib/wholesale";

type ApiProduct = {
  id: string; name: string; sku?: string | null; media?: ProductMediaLike[];
  variants?: { attributes?: { color?: string } | null }[];
};
type Draft = { name: string; code: string; color: string; image: string; qty: string; unit_price: string; product_id: string | null };
const EMPTY_LINE: Draft = { name: "", code: "", color: "", image: "", qty: "", unit_price: "", product_id: null };

async function upload(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  const r = await fetch(`${API}/uploads`, { method: "POST", body: form });
  if (!r.ok) throw new Error("Upload failed.");
  return (await r.json()).url;
}

/**
 * Create or edit a wholesale invoice. Lines are saved as snapshots, so
 * changing the product later never changes this invoice, and the wholesale
 * price here never touches the product's own prices.
 */
export default function WholesaleInvoiceForm({ invoice }: { invoice?: WInvoice | null }) {
  const router = useRouter();
  const [clients, setClients] = useState<WClient[]>([]);
  const [products, setProducts] = useState<ApiProduct[]>([]);
  const [clientId, setClientId] = useState(invoice?.client_id ?? "");
  const [client, setClient] = useState({
    name: invoice?.client_name ?? "", business_name: invoice?.business_name ?? "",
    phone: invoice?.client_phone ?? "", address: invoice?.client_address ?? "",
  });
  const [date, setDate] = useState(invoice ? toDhakaInput(invoice.invoice_date) : todayDhaka());
  const [lines, setLines] = useState<WLine[]>(invoice?.items ?? []);
  const [discount, setDiscount] = useState(String(invoice?.discount || ""));
  const [delivery, setDelivery] = useState(String(invoice?.delivery_charge || ""));
  const [note, setNote] = useState(invoice?.note ?? "");
  const [receivedNow, setReceivedNow] = useState("");
  const [receivedMethod, setReceivedMethod] = useState("cash");

  const [mode, setMode] = useState<"existing" | "manual">("existing");
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<ApiProduct | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY_LINE);
  const [editing, setEditing] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    call<WClient[]>("/wholesale/clients").then(setClients).catch(() => {});
    call<ApiProduct[]>("/products").then((d) => setProducts(Array.isArray(d) ? d : [])).catch(() => {});
  }, []);

  function chooseClient(id: string) {
    setClientId(id);
    const c = clients.find((x) => x.id === id);
    setClient(c ? { name: c.name, business_name: c.business_name ?? "", phone: c.phone, address: c.address ?? "" } : { name: "", business_name: "", phone: "", address: "" });
  }

  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q || picked) return [];
    return products.filter((p) => p.name.toLowerCase().includes(q) || String(p.sku ?? "").toLowerCase().includes(q)).slice(0, 8);
  }, [search, products, picked]);

  const colorsOf = (p: ApiProduct) => Array.from(new Set((p.variants ?? []).map((v) => String(v.attributes?.color ?? "")).filter(Boolean)));

  function pickProduct(p: ApiProduct) {
    const color = colorsOf(p)[0] ?? "";
    setPicked(p);
    setSearch(p.name);
    setDraft((d) => ({ ...d, product_id: p.id, name: p.name, code: p.sku ?? "", color, image: variantImage(p.media ?? [], color) ?? "" }));
  }

  function setColor(color: string) {
    setDraft((d) => ({ ...d, color, image: picked ? variantImage(picked.media ?? [], color) ?? d.image : d.image }));
  }

  function resetDraft() {
    setDraft(EMPTY_LINE); setPicked(null); setSearch(""); setEditing(null);
  }

  function saveLine() {
    setError(null);
    const qty = Math.floor(Number(draft.qty));
    const price = Number(draft.unit_price);
    if (!draft.name.trim()) return setError("Product name is required.");
    if (!(qty > 0)) return setError("Quantity must be at least 1 pair.");
    if (!(price >= 0) || draft.unit_price === "") return setError("Enter the wholesale price per pair.");
    const line: WLine = {
      product_id: draft.product_id, name: draft.name.trim(), code: draft.code.trim() || null,
      color: draft.color.trim() || null, image: draft.image || null, qty, unit_price: price, total: Math.round(qty * price * 100) / 100,
    };
    setLines((ls) => (editing === null ? [...ls, line] : ls.map((l, i) => (i === editing ? line : l))));
    resetDraft();
  }

  function editLine(i: number) {
    const l = lines[i];
    setEditing(i);
    setMode(l.product_id ? "existing" : "manual");
    const p = l.product_id ? products.find((x) => x.id === l.product_id) ?? null : null;
    setPicked(p);
    setSearch(l.name);
    setDraft({ name: l.name, code: l.code ?? "", color: l.color ?? "", image: l.image ?? "", qty: String(l.qty), unit_price: String(l.unit_price), product_id: l.product_id });
  }

  const subtotal = lines.reduce((t, l) => t + l.total, 0);
  const pairs = lines.reduce((t, l) => t + l.qty, 0);
  const grand = subtotal - (Number(discount) || 0) + (Number(delivery) || 0);
  const alreadyReceived = invoice?.received ?? 0;
  const due = grand - alreadyReceived - (Number(receivedNow) || 0);

  async function save() {
    setError(null);
    if (!lines.length) return setError("Add at least one product.");
    if (!clientId && (!client.name.trim() || !client.phone.trim())) return setError("Choose a client, or enter the new client's name and phone.");
    if (grand < 0) return setError("Discount is more than the total.");
    if (grand + 0.009 < alreadyReceived) return setError(`${taka(alreadyReceived)} has already been received — the grand total cannot be lower.`);
    setSaving(true);
    try {
      const body: any = {
        ...(clientId ? { client_id: clientId } : {}),
        client,
        invoice_date: date,
        items: lines,
        discount: Number(discount) || 0,
        delivery_charge: Number(delivery) || 0,
        note,
      };
      if (!invoice && Number(receivedNow) > 0) { body.received_now = Number(receivedNow); body.received_method = receivedMethod; }
      const saved = invoice
        ? await call<WInvoice>(`/wholesale/invoices/${invoice.id}`, "PATCH", body)
        : await call<WInvoice>("/wholesale/invoices", "POST", body);
      router.push(`/wholesale/invoices/${saved.id}`);
    } catch (e: any) {
      setError(e?.message ?? "Could not save.");
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Client */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-[240px] flex-1">
            <span className={lbl}>Client</span>
            <select className={field} value={clientId} onChange={(e) => chooseClient(e.target.value)}>
              <option value="">+ New client (type below)</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}{c.business_name ? ` — ${c.business_name}` : ""} · {c.phone}</option>)}
            </select>
          </label>
          <label className="w-44">
            <span className={lbl}>Invoice date</span>
            <input type="date" className={field} value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <div className="text-xs text-slate-500">
            Invoice number: <b className="font-mono text-slate-800">{invoice?.invoice_number ?? "WH-…… (given on save)"}</b>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label><span className={lbl}>Client name *</span><input className={field} value={client.name} onChange={(e) => setClient({ ...client, name: e.target.value })} /></label>
          <label><span className={lbl}>Business / shop name</span><input className={field} value={client.business_name} onChange={(e) => setClient({ ...client, business_name: e.target.value })} /></label>
          <label><span className={lbl}>Phone *</span><input className={field} inputMode="tel" value={client.phone} disabled={!!clientId} onChange={(e) => setClient({ ...client, phone: e.target.value })} placeholder="01XXXXXXXXX" /></label>
          <label><span className={lbl}>Full address</span><input className={field} value={client.address} onChange={(e) => setClient({ ...client, address: e.target.value })} /></label>
        </div>
        {clientId && <p className="text-[11px] text-slate-400">Changes to name, shop or address are saved to this client too.</p>}
      </section>

      {/* Add product */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center gap-2">
          <p className="mr-auto text-sm font-semibold text-slate-900">{editing === null ? "Add product" : `Edit line ${editing + 1}`}</p>
          {(["existing", "manual"] as const).map((m) => (
            <button key={m} type="button" onClick={() => { setMode(m); if (editing === null) resetDraft(); }}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${mode === m ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 text-slate-600"}`}>
              {m === "existing" ? "Select existing product" : "Manual entry"}
            </button>
          ))}
        </div>

        {mode === "existing" ? (
          <div className="relative">
            <span className={lbl}>Product</span>
            <input className={field} value={search} onChange={(e) => { setSearch(e.target.value); setPicked(null); }} placeholder="Search name or code…" />
            {matches.length > 0 && (
              <div className="absolute z-20 mt-1 w-full divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-lg">
                {matches.map((p) => {
                  const img = variantImage(p.media ?? [], null);
                  return (
                    <button key={p.id} type="button" onClick={() => pickProduct(p)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-slate-50">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {img ? <img src={img} alt="" className="h-9 w-9 rounded-md object-cover" /> : <div className="h-9 w-9 rounded-md bg-slate-100" />}
                      <span className="flex-1 text-sm">{p.name}</span>
                      <span className="font-mono text-[11px] text-slate-400">{p.sku}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <label><span className={lbl}>Product name *</span><input className={field} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
            <label><span className={lbl}>Product code</span><input className={field} value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value })} /></label>
          </div>
        )}

        {(mode === "manual" || picked || editing !== null) && (
          <div className="flex flex-wrap items-end gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {draft.image ? <img src={draft.image} alt="" className="h-14 w-14 rounded-lg border border-slate-200 object-cover" /> : <div className="h-14 w-14 rounded-lg bg-slate-100" />}
            {mode === "manual" && (
              <label className={`${btn} cursor-pointer`}>
                {uploading ? "Uploading…" : draft.image ? "Change image" : "Upload image"}
                <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
                  const f = e.target.files?.[0]; if (!f) return;
                  setUploading(true);
                  try { const url = await upload(f); setDraft((d) => ({ ...d, image: url })); } catch { setError("Image upload failed."); }
                  finally { setUploading(false); e.target.value = ""; }
                }} />
              </label>
            )}
            <label className="w-40">
              <span className={lbl}>Color</span>
              {mode === "existing" && picked && colorsOf(picked).length ? (
                <select className={field} value={draft.color} onChange={(e) => setColor(e.target.value)}>
                  {colorsOf(picked).map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              ) : (
                <input className={field} value={draft.color} onChange={(e) => setDraft({ ...draft, color: e.target.value })} />
              )}
            </label>
            <label className="w-28"><span className={lbl}>Qty (pairs)</span><input className={field} inputMode="numeric" value={draft.qty} onChange={(e) => setDraft({ ...draft, qty: e.target.value.replace(/\D/g, "") })} /></label>
            <label className="w-36"><span className={lbl}>Price / pair (৳)</span><input className={field} inputMode="decimal" value={draft.unit_price} onChange={(e) => setDraft({ ...draft, unit_price: e.target.value.replace(/[^\d.]/g, "") })} /></label>
            <div className="pb-2 text-sm text-slate-600">= <b>{taka((Number(draft.qty) || 0) * (Number(draft.unit_price) || 0))}</b></div>
            <button type="button" onClick={saveLine} className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800">
              {editing === null ? "+ Add to invoice" : "Update line"}
            </button>
            {editing !== null && <button type="button" onClick={resetDraft} className={btn}>Cancel edit</button>}
          </div>
        )}
        <p className="text-[11px] text-slate-400">The wholesale price is only for this invoice — product prices are never changed.</p>
      </section>

      {/* Lines */}
      <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
            <tr>{["Image", "Product", "Color", "Qty (pair)", "Unit price", "Total", ""].map((h) => <th key={h} className="px-4 py-2 text-left">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {lines.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-400">No products yet.</td></tr>}
            {lines.map((l, i) => (
              <tr key={i} className={editing === i ? "bg-teal-50/50" : ""}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <td className="px-4 py-2">{l.image ? <img src={l.image} alt="" className="h-10 w-10 rounded-md object-cover" /> : <div className="h-10 w-10 rounded-md bg-slate-100" />}</td>
                <td className="px-4 py-2"><p className="font-medium">{l.name}</p>{l.code && <p className="font-mono text-[11px] text-slate-400">{l.code}</p>}</td>
                <td className="px-4 py-2">{l.color ?? "—"}</td>
                <td className="px-4 py-2 tabular-nums">{l.qty}</td>
                <td className="px-4 py-2 tabular-nums">{taka(l.unit_price)}</td>
                <td className="px-4 py-2 font-semibold tabular-nums">{taka(l.total)}</td>
                <td className="whitespace-nowrap px-4 py-2">
                  <button type="button" onClick={() => editLine(i)} className="mr-3 text-xs font-semibold text-teal-700 hover:underline">Edit</button>
                  <button type="button" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} className="text-xs font-semibold text-rose-600 hover:underline">Remove</button>
                </td>
              </tr>
            ))}
          </tbody>
          {lines.length > 0 && (
            <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold">
              <tr><td /><td className="px-4 py-2">Total</td><td /><td className="px-4 py-2 tabular-nums">{pairs}</td><td /><td className="px-4 py-2 tabular-nums">{taka(subtotal)}</td><td /></tr>
            </tfoot>
          )}
        </table>
      </section>

      {/* Summary */}
      <section className="grid gap-5 rounded-2xl border border-slate-200 bg-white p-5 lg:grid-cols-2">
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label><span className={lbl}>Discount (৳)</span><input className={field} inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value.replace(/[^\d.]/g, ""))} /></label>
            <label><span className={lbl}>Delivery / transport (৳)</span><input className={field} inputMode="decimal" value={delivery} onChange={(e) => setDelivery(e.target.value.replace(/[^\d.]/g, ""))} /></label>
          </div>
          {!invoice && (
            <div className="grid grid-cols-2 gap-3">
              <label><span className={lbl}>Received now (optional)</span><input className={field} inputMode="decimal" value={receivedNow} onChange={(e) => setReceivedNow(e.target.value.replace(/[^\d.]/g, ""))} /></label>
              <label><span className={lbl}>Method</span>
                <select className={field} value={receivedMethod} onChange={(e) => setReceivedMethod(e.target.value)}>
                  {METHODS.map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
                </select>
              </label>
            </div>
          )}
          <label className="block"><span className={lbl}>Note</span><textarea rows={2} className={field} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. sizes 39–44 × 4 each" /></label>
        </div>
        <dl className="space-y-1.5 text-sm">
          {[
            ["Total product items", String(lines.length)],
            ["Total quantity", `${pairs} pairs (${dozenText(pairs)})`],
            ["Subtotal", taka(subtotal)],
            ["Discount", `− ${taka(Number(discount) || 0)}`],
            ["Delivery / transport", `+ ${taka(Number(delivery) || 0)}`],
          ].map(([k, v]) => <div key={k} className="flex justify-between"><dt className="text-slate-500">{k}</dt><dd className="tabular-nums">{v}</dd></div>)}
          <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold"><dt>Grand total</dt><dd className="tabular-nums">{taka(grand)}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">Received</dt><dd className="tabular-nums text-emerald-700">{taka(alreadyReceived + (Number(receivedNow) || 0))}</dd></div>
          <div className="flex justify-between font-semibold"><dt>Remaining due</dt><dd className={`tabular-nums ${due > 0 ? "text-rose-600" : "text-emerald-700"}`}>{taka(Math.max(0, due))}</dd></div>
        </dl>
      </section>

      {error && <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}
      <div className="flex gap-3">
        <button onClick={save} disabled={saving} className="rounded-xl bg-teal-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-teal-500 disabled:opacity-50">
          {saving ? "Saving…" : invoice ? "Save changes" : "Save invoice"}
        </button>
        <button onClick={() => router.back()} className={btn}>Cancel</button>
      </div>
    </div>
  );
}
