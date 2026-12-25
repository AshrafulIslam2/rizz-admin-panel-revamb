"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  type Category, type Entry, type Material, type Setup, type Slip, api, dayText, monthText, newKey, num, query, tk, today, unitFactor, useSave,
} from "@/lib/expenses";
import { Combo, MaterialPicker, OptionInput, PictureInput, type PurchaseLite, PurchasePicker, SlipInput, type SupplierLite, SupplierPicker } from "./pickers";
import { MachineEdit } from "./machine-edit";
import { type PayDraft, PayRows, blankPay, payBody, payTotals } from "./pay";
import { Card, Check, Empty, Field, Group, Modal, NumInput, SaveNotice, Tabs, Thumb, btn, field, mini, primary, small } from "./ui";

const n = (s: string) => Number(s) || 0;
const r2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;

type FormProps = { setup: Setup; reload: () => Promise<unknown>; initial?: Entry; onSaved: (e: Entry, again: boolean) => void; canPay: boolean };

// ── Shared parts ────────────────────────────────────────────────────────────

function LocationSelect({ setup, value, onChange, type }: { setup: Setup; value: string; onChange: (v: string) => void; type?: string }) {
  const list = setup.locations.filter((l) => l.active || l.id === value);
  const first = type ? list.filter((l) => l.type === type) : [];
  return (
    <select className={field} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Choose</option>
      {[...first, ...list.filter((l) => !first.includes(l))].map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
    </select>
  );
}
const firstPlace = (setup: Setup, type: string) => setup.locations.find((l) => l.active && l.type === type)?.id ?? setup.locations.find((l) => l.active)?.id ?? "";

/** A supplier from the list, or just a name typed for this entry. */
function PayeePicker({ setup, value, onChange, placeholder }: { setup: Setup; value: SupplierLite | null; onChange: (v: SupplierLite | null) => void; placeholder: string }) {
  void setup;
  return (
    <Combo<SupplierLite> value={value} onPick={onChange} placeholder={placeholder}
      load={(t) => api<{ rows: SupplierLite[] }>(`/suppliers${query({ search: t, active: "true" })}`).then((r) => r.rows.slice(0, 20))}
      show={(s) => <span className="block truncate font-semibold">{s.name}{s.id === "-" && <span className="font-normal text-slate-500"> · name only</span>}</span>}
      row={(s) => <><span className="font-semibold">{s.name}</span><span className="block text-[11px] text-slate-500">Supplier{s.phone ? ` · ${s.phone}` : ""}</span></>}
      create={{ label: (t) => (t ? `Use “${t}” as the name only` : "Type a name to use it without adding a supplier"), onClick: (t) => t && onChange({ id: "-", name: t }) }} />
  );
}
const payeeOf = (e?: Entry): SupplierLite | null => (e?.supplier ? { id: e.supplier.id, name: e.supplier.name } : e?.party_name ? { id: "-", name: e.party_name } : null);
const payeeBody = (p: SupplierLite | null) => ({ supplier_id: p && p.id !== "-" ? p.id : null, party_name: p?.name ?? null });

/** Paid in full / part / not yet, then one row per method. */
function PaySection({ setup, total, rows, setRows, full, setFull, canPay }: { setup: Setup; total: number; rows: PayDraft[]; setRows: (r: PayDraft[]) => void; full: boolean; setFull: (v: boolean) => void; canPay: boolean }) {
  // While "paid in full" is on, the amount follows the total.
  useEffect(() => {
    if (full && rows.length === 1 && rows[0].amount !== (total ? String(total) : "")) setRows([{ ...rows[0], amount: total ? String(total) : "" }]);
  }, [full, total, rows, setRows]);
  if (!canPay) return <Card title="Payment"><p className="text-sm text-slate-500">Your login cannot record payments. Save the entry; someone with payment rights adds what was paid.</p></Card>;
  const none = !full && rows.every((r) => !n(r.amount));
  const pill = (on: boolean) => `rounded-lg border px-3 py-1.5 text-xs font-semibold ${on ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-slate-400"}`;
  return (
    <Card title="Payment" sub="The charge is on top of what the payee gets; it is counted as its own expense."
      right={<div className="flex gap-1.5"><button type="button" className={pill(full)} onClick={() => { setRows([rows[0]]); setFull(true); }}>Paid in full</button><button type="button" className={pill(none)} onClick={() => { setFull(false); setRows([{ ...rows[0], amount: "" }]); }}>Not paid yet</button></div>}>
      <PayRows rows={rows} setup={setup} due={total} onChange={(next) => { if (full && (next.length > 1 || next[0]?.amount !== rows[0]?.amount)) setFull(false); setRows(next); }} />
    </Card>
  );
}

function SaveBar({ save, editing, disabled, total, onSave }: { save: ReturnType<typeof useSave>; editing: boolean; disabled: boolean; total?: number; onSave: (again: boolean) => void }) {
  return (
    <div className="sticky bottom-0 z-20 -mx-1 space-y-3 rounded-t-2xl border border-slate-200 bg-white/95 p-4 shadow-[0_-8px_24px_-16px_rgba(15,23,42,.4)] backdrop-blur">
      <SaveNotice save={save} />
      <div className="flex flex-wrap items-center justify-end gap-3">
        {total !== undefined && <p className="mr-auto text-sm text-slate-500">Total <b className="text-lg tabular-nums text-slate-900">{tk(total)}</b></p>}
        {!editing && <button type="button" className={btn} disabled={disabled || save.busy} onClick={() => onSave(true)}>Save and add another</button>}
        <button type="button" className={primary} disabled={disabled || save.busy} onClick={() => onSave(false)}>{save.busy ? "Saving…" : editing ? "Save changes" : "Save"}</button>
      </div>
    </div>
  );
}

// ── Bills and other expenses ────────────────────────────────────────────────

const GROUPS = [{ key: "factory", label: "Factory" }, { key: "showroom", label: "Showroom" }, { key: "general", label: "Other / manual" }, { key: "charges", label: "Bank & charges" }] as const;
type GroupKey = (typeof GROUPS)[number]["key"];
type Item = { key: string; name: string; qty: string; unit: string; price: string };
const blankItem = (): Item => ({ key: newKey(), name: "", qty: "1", unit: "Piece", price: "" });

export function ExpenseForm({ setup, reload, initial, onSaved, canPay, preset }: FormProps & { preset?: { group?: string; category?: string; machine?: string } }) {
  const find = (id?: string | null) => setup.categories.find((c) => c.id === id || c.key === id);
  const start = find(initial?.category_id ?? preset?.category);
  const [group, setGroup] = useState<GroupKey>((start?.group ?? (preset?.group as GroupKey) ?? "factory"));
  const [categoryId, setCategoryId] = useState(start?.id ?? "");
  const [subId, setSubId] = useState(initial?.subcategory_id ?? "");
  const [date, setDate] = useState(initial?.date ?? today());
  const [month, setMonth] = useState(initial?.month ?? today().slice(0, 7));
  const [place, setPlace] = useState(initial?.location_id ?? firstPlace(setup, start?.group === "showroom" || preset?.group === "showroom" ? "showroom" : start?.group === "general" || start?.group === "charges" ? "other" : "factory"));
  const [name, setName] = useState(initial?.name ?? "");
  const [amount, setAmount] = useState(initial && !initial.lines.length ? String(initial.total) : "");
  const [items, setItems] = useState<Item[] | null>(initial?.lines.length ? initial.lines.map((l) => ({ key: newKey(), name: l.name, qty: String(l.qty), unit: l.unit, price: String(l.unit_price) })) : null);
  const [discount, setDiscount] = useState(initial?.discount ? String(initial.discount) : "");
  const [machineId, setMachineId] = useState(initial?.machine_id ?? preset?.machine ?? "");
  const [from, setFrom] = useState(initial?.meta?.rent_from ?? "");
  const [to, setTo] = useState(initial?.meta?.rent_to ?? "");
  const [payee, setPayee] = useState<SupplierLite | null>(payeeOf(initial));
  const [bill, setBill] = useState(initial?.bill_no ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [files, setFiles] = useState<Slip[]>([]);
  const [rows, setRows] = useState<PayDraft[]>([blankPay(setup)]);
  const [full, setFull] = useState(!initial);
  const [adding, setAdding] = useState<null | "category" | "sub" | "machine">(null);
  const [key, setKey] = useState(newKey);
  const save = useSave();

  const category = find(categoryId);
  const sub = category?.children.find((c) => c.id === subId);
  const ask = new Set([...(category?.fields ?? []), ...(sub?.fields ?? [])]);
  const cats = setup.categories.filter((c) => c.group === group && (c.active || c.id === categoryId));
  const total = r2(items ? items.reduce((t, i) => t + r2(n(i.qty) * n(i.price)), 0) - n(discount) : n(amount));
  const units = (setup.lists.unit ?? []).filter((o) => o.active).map((o) => o.value);

  function choose(c: Category) {
    setCategoryId(c.id); setSubId("");
    if (!c.fields.includes("items")) setItems(null);
    const want = c.group === "showroom" ? "showroom" : c.group === "factory" ? "factory" : "other";
    if (setup.locations.find((l) => l.id === place)?.type !== want) setPlace(firstPlace(setup, want));
  }
  const submit = (again: boolean) => save.run(async (ok) => {
    const body = {
      kind: "expense", category_id: categoryId, subcategory_id: subId || null, date, location_id: place, name: ask.has("name") || initial ? name || null : null,
      month: ask.has("month") ? month : null, machine_id: ask.has("machine") ? machineId || null : null, rent_from: ask.has("duration") ? from || null : null, rent_to: ask.has("duration") ? to || null : null,
      ...payeeBody(payee), bill_no: bill, description, note, attachment_ids: files.map((f) => f.id), confirm_duplicate: ok,
      ...(items ? { lines: items.filter((i) => i.name.trim() || n(i.price)).map((i) => ({ name: i.name, qty: i.qty, unit: i.unit, unit_price: i.price })), discount: discount || 0 } : { amount }),
    };
    const e = initial ? await api<Entry>(`/entries/${initial.id}`, "PATCH", { ...body, updated_at: initial.updated_at })
      : await api<Entry>("/entries", "POST", { ...body, payments: canPay ? payBody(rows) : [], client_key: key });
    if (again) {
      setKey(newKey()); setName(""); setAmount(""); setItems(null); setDiscount(""); setPayee(null); setBill(""); setDescription(""); setNote(""); setFiles([]); setRows([blankPay(setup)]); setFull(true);
    }
    onSaved(e, again);
  });

  return (
    <div className="space-y-5">
      <Card title="What is it for?">
        <div className="space-y-3">
          <Tabs value={group} onChange={(g) => { setGroup(g); setCategoryId(""); setSubId(""); }} items={GROUPS.map((g) => ({ key: g.key, label: g.label }))} />
          <div className="flex flex-wrap gap-2">
            {cats.map((c) => <button key={c.id} type="button" aria-pressed={c.id === categoryId} onClick={() => choose(c)} className={`rounded-xl border px-3.5 py-2 text-sm font-semibold transition ${c.id === categoryId ? "border-teal-700 bg-teal-700 text-white" : "border-slate-200 text-slate-700 hover:border-teal-500"}`}>{c.name}</button>)}
            <button type="button" onClick={() => setAdding("category")} className="rounded-xl border border-dashed border-slate-300 px-3.5 py-2 text-sm font-semibold text-slate-500 hover:border-teal-500 hover:text-teal-700">+ New category</button>
          </div>
          {category && (category.children.some((c) => c.active) || !category.key) && (
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
              <span className="text-xs text-slate-500">Subcategory</span>
              {category.children.filter((c) => c.active || c.id === subId).map((c) => <button key={c.id} type="button" aria-pressed={c.id === subId} onClick={() => setSubId(c.id === subId ? "" : c.id)} className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${c.id === subId ? "border-teal-700 bg-teal-50 text-teal-800" : "border-slate-200 text-slate-600 hover:border-teal-500"}`}>{c.name}</button>)}
              <button type="button" className={mini} onClick={() => setAdding("sub")}>+ Subcategory</button>
            </div>
          )}
          {group === "showroom" && <p className="text-xs text-slate-500">Showroom employee salaries are paid in <Link href="/expenses/salary" className="font-semibold text-teal-700 hover:underline">Salary Management</Link> and are counted here by themselves; do not enter them again.</p>}
          {group === "charges" && <p className="text-xs text-slate-500">Charges on payments are added by themselves. Use this only for a charge that came alone, like a yearly bank fee or a cash-out.</p>}
        </div>
      </Card>

      {category ? (
        <>
          <Card title={category.name}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Date" required><input type="date" className={field} value={date} max={today()} onChange={(e) => setDate(e.target.value)} /></Field>
              {ask.has("month") && <Field label="Bill month" required><input type="month" className={field} value={month} onChange={(e) => setMonth(e.target.value)} /></Field>}
              <Field label="Location" required><LocationSelect setup={setup} value={place} onChange={setPlace} type={category.group} /></Field>
              {!items && <Field label={category.key === "machine_maintenance" ? "Repair cost" : "Amount"} required><NumInput value={amount} onChange={setAmount} placeholder="0" /></Field>}
              {(ask.has("name") || initial) && <Field label="Expense name" className="sm:col-span-2"><input className={field} value={name} placeholder={category.name} onChange={(e) => setName(e.target.value)} /></Field>}
              {ask.has("machine") && <Group label="Machine" className="sm:col-span-2"><span className="flex gap-1.5"><select className={field} aria-label="Machine" value={machineId} onChange={(e) => { setMachineId(e.target.value); const m = setup.machines.find((x) => x.id === e.target.value); if (m?.rent_amount && category.key === "machine_rent" && !amount) setAmount(String(m.rent_amount)); }}><option value="">Choose</option>{setup.machines.filter((m) => category.key !== "machine_rent" || m.ownership === "rented" || m.id === machineId).map((m) => <option key={m.id} value={m.id}>{m.name} ({m.code}){m.owner_name ? ` — ${m.owner_name}` : ""}</option>)}</select><button type="button" className={mini} onClick={() => setAdding("machine")}>+ New</button></span></Group>}
              {ask.has("duration") && <><Field label="From"><input type="date" className={field} value={from} onChange={(e) => setFrom(e.target.value)} /></Field><Field label="To"><input type="date" className={field} value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} /></Field></>}
              {(ask.has("payee") || payee) && <Group label="Paid to" className="sm:col-span-2"><PayeePicker setup={setup} value={payee} onChange={setPayee} placeholder="Supplier, or type a name" /></Group>}
              <Field label="Bill / invoice no."><input className={field} value={bill} onChange={(e) => setBill(e.target.value)} /></Field>
              {ask.has("description") && <Field label="Description" className="sm:col-span-2 lg:col-span-4"><input className={field} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>}
              <Field label="Note" className="sm:col-span-2 lg:col-span-4"><input className={field} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
            </div>
            {ask.has("items") && !items && <button type="button" className={`${mini} mt-4`} onClick={() => { setItems([{ ...blankItem(), name, price: amount }]); setAmount(""); }}>+ Several items in this bill</button>}
            {items && (
              <div className="mt-4 space-y-2">
                {items.map((it) => (
                  <div key={it.key} className="grid grid-cols-2 items-end gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-[1fr_90px_130px_120px_110px_auto]">
                    <Field label="Item" className="col-span-2 sm:col-span-1"><input className={field} value={it.name} onChange={(e) => setItems(items.map((x) => (x.key === it.key ? { ...x, name: e.target.value } : x)))} /></Field>
                    <Field label="Quantity"><NumInput value={it.qty} onChange={(v) => setItems(items.map((x) => (x.key === it.key ? { ...x, qty: v } : x)))} /></Field>
                    <Field label="Unit"><select className={field} value={it.unit} onChange={(e) => setItems(items.map((x) => (x.key === it.key ? { ...x, unit: e.target.value } : x)))}>{units.map((u) => <option key={u}>{u}</option>)}</select></Field>
                    <Field label="Unit price"><NumInput value={it.price} onChange={(v) => setItems(items.map((x) => (x.key === it.key ? { ...x, price: v } : x)))} /></Field>
                    <p className="pb-2 text-right text-sm font-semibold tabular-nums">{tk(r2(n(it.qty) * n(it.price)))}</p>
                    <button type="button" aria-label="Remove item" className="pb-2 text-slate-400 hover:text-rose-700" onClick={() => setItems(items.length > 1 ? items.filter((x) => x.key !== it.key) : null)}>✕</button>
                  </div>
                ))}
                <div className="flex flex-wrap items-center justify-between gap-3"><button type="button" className={mini} onClick={() => setItems([...items, blankItem()])}>+ Item</button><label className="flex items-center gap-2 text-sm text-slate-600">Discount <NumInput className={`${small} w-28 text-right`} value={discount} onChange={setDiscount} placeholder="0" /></label></div>
              </div>
            )}
            <div className="mt-4"><SlipInput files={files} onChange={setFiles} label={ask.has("slip") ? "Upload the slip" : "Slip / receipt"} /></div>
          </Card>
          {!initial && <PaySection setup={setup} total={total} rows={rows} setRows={setRows} full={full} setFull={setFull} canPay={canPay} />}
          <SaveBar save={save} editing={!!initial} total={total} disabled={total <= 0 || !place} onSave={submit} />
        </>
      ) : <Card><Empty>Choose a category to begin.</Empty></Card>}
      {adding === "machine" && <MachineEdit setup={setup} rented={category?.key === "machine_rent"} onClose={() => setAdding(null)} onSaved={async (m) => { await reload(); setMachineId(m.id); if (m.rent_amount && !amount) setAmount(String(m.rent_amount)); setAdding(null); }} />}
      {adding && adding !== "machine" && <NewCategory group={group} parent={adding === "sub" ? category : undefined} onClose={() => setAdding(null)} onSaved={async (c) => { await reload(); setAdding(null); if (adding === "sub") setSubId(c.id); else setCategoryId(c.id); }} />}
    </div>
  );
}

export function NewCategory({ group, parent, onClose, onSaved }: { group: string; parent?: Category; onClose: () => void; onSaved: (c: Category) => void }) {
  const [name, setName] = useState("");
  const [monthly, setMonthly] = useState(false);
  const save = useSave();
  return (
    <Modal title={parent ? `New subcategory under ${parent.name}` : "New expense category"} sub="It will be on the list from now on." onClose={onClose}>
      <Field label="Name" required><input className={field} autoFocus value={name} onChange={(e) => setName(e.target.value)} /></Field>
      {!parent && <Check checked={monthly} onChange={setMonthly}>It is a monthly bill (ask for the month)</Check>}
      <SaveNotice save={save} />
      <div className="flex justify-end gap-2"><button type="button" className={btn} onClick={onClose}>Cancel</button><button type="button" className={primary} disabled={save.busy || !name.trim()} onClick={() => save.run(async () => { onSaved(await api("/setup/categories", "POST", parent ? { name, parent_id: parent.id } : { name, group, fields: monthly ? ["month", "description", "slip"] : ["name", "description", "payee", "items"] })); })}>Add</button></div>
    </Modal>
  );
}

// ── Raw material purchase ───────────────────────────────────────────────────

type BuyLine = {
  key: string; m: Material | null; name: string; code: string | null; image: string | null; color: string; thickness: string; size: string; bySize: boolean; sizes: Record<string, string>;
  qty: string; unit: string; price: string; typed: boolean; note: string; last: LastPrice[];
};
type LastPrice = { color: string | null; thickness: string | null; size: string | null; unit: string; unit_price: number; date: string; supplier: string | null };

const lineQty = (l: BuyLine) => (l.bySize ? Object.values(l.sizes).reduce((t, v) => t + n(v), 0) / unitFactor(l.unit) : n(l.qty));
const lineTotal = (l: BuyLine) => r2(lineQty(l) * n(l.price));
const lastFor = (l: Pick<BuyLine, "last" | "color" | "thickness" | "unit">) =>
  l.last.find((p) => p.unit === l.unit && (p.color ?? "") === l.color && (p.thickness ?? "") === l.thickness) ?? l.last.find((p) => p.unit === l.unit && (p.thickness ?? "") === l.thickness) ?? l.last.find((p) => p.unit === l.unit);

export function PurchaseForm({ setup, reload, initial, onSaved, canPay }: FormProps) {
  const [supplier, setSupplier] = useState<SupplierLite | null>(initial?.supplier ? { id: initial.supplier.id, name: initial.supplier.name, company_name: initial.supplier.company_name } : null);
  const [date, setDate] = useState(initial?.date ?? today());
  const [place, setPlace] = useState(initial?.location_id ?? firstPlace(setup, "factory"));
  const [bill, setBill] = useState(initial?.bill_no ?? "");
  const [lines, setLines] = useState<BuyLine[]>([]);
  const [discount, setDiscount] = useState(initial?.discount ? String(initial.discount) : "");
  const [extra, setExtra] = useState(initial?.extra_charges ? String(initial.extra_charges) : "");
  const [extraNote, setExtraNote] = useState(initial?.meta?.extra_note ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [files, setFiles] = useState<Slip[]>([]);
  const [rows, setRows] = useState<PayDraft[]>([blankPay(setup)]);
  const [full, setFull] = useState(false);
  const [key, setKey] = useState(newKey);
  const [loading, setLoading] = useState(!!initial);
  const save = useSave();

  // Editing: bring each line back with its material, so colours and sizes can be changed.
  useEffect(() => {
    if (!initial) return;
    let live = true;
    (async () => {
      const ids = [...new Set(initial.lines.map((l) => l.material_id).filter(Boolean))] as string[];
      const mats = new Map((await Promise.all(ids.map((id) => api<Material & { last_prices: LastPrice[] }>(`/materials/${id}`).catch(() => null)))).filter(Boolean).map((m) => [m!.id, m!]));
      if (!live) return;
      setLines(initial.lines.map((l) => { const m = l.material_id ? mats.get(l.material_id) ?? null : null; return { key: newKey(), m, name: l.name, code: l.code, image: l.image, color: l.color ?? "", thickness: l.thickness ?? "", size: l.size ?? "", bySize: !!l.size_qty, sizes: Object.fromEntries(Object.entries(l.size_qty ?? {}).map(([k, v]) => [k, String(v)])), qty: String(l.qty), unit: l.unit, price: String(l.unit_price), typed: true, note: l.note ?? "", last: m?.last_prices ?? [] }; }));
      setLoading(false);
    })();
    return () => { live = false; };
  }, [initial]);

  const set = (k: string, patch: Partial<BuyLine>) => setLines((all) => all.map((l) => {
    if (l.key !== k) return l;
    const next = { ...l, ...patch };
    // The last price of this colour / thickness fills in until a price is typed.
    if (!next.typed && ("color" in patch || "thickness" in patch || "unit" in patch || "last" in patch)) { const p = lastFor(next); next.price = p ? String(p.unit_price) : ""; }
    return next;
  }));
  function fresh(m: Material, patch: Partial<BuyLine> = {}): BuyLine {
    return { key: newKey(), m, name: m.name, code: m.code, image: m.image, color: m.colors.length === 1 ? m.colors[0] : "", thickness: m.thicknesses.length === 1 ? m.thicknesses[0] : "", size: "", bySize: m.size_wise && m.sizes.length > 0, sizes: {}, qty: "", unit: m.unit, price: m.last_unit === m.unit && m.last_price !== null ? String(m.last_price) : "", typed: false, note: "", last: [], ...patch };
  }
  async function add(m: Material) {
    const line = fresh(m);
    setLines((x) => [...x, line]);
    if (!supplier && m.default_supplier) setSupplier(m.default_supplier);
    const full2 = await api<Material & { last_prices: LastPrice[] }>(`/materials/${m.id}`).catch(() => null);
    if (full2) set(line.key, { last: full2.last_prices, m: full2 });
  }
  const twin = (l: BuyLine, patch: Partial<BuyLine>) => setLines((all) => { const i = all.findIndex((x) => x.key === l.key); const c = { ...l, key: newKey(), qty: "", sizes: {}, typed: false, note: "", ...patch }; const p = lastFor(c); c.price = p ? String(p.unit_price) : l.price; return [...all.slice(0, i + 1), c, ...all.slice(i + 1)]; });
  /** "4/5, 3/4" → 4 mm × 5 and 3 mm × 4 */
  function quick(l: BuyLine, text: string) {
    const parts = text.split(/[,;]+/).map((p) => p.trim().match(/^(\d+(?:\.\d+)?)\s*(?:mm)?\s*[/x×*=]\s*(\d+(?:\.\d+)?)$/i)).filter(Boolean) as RegExpMatchArray[];
    if (!parts.length) return false;
    setLines((all) => all.flatMap((x) => (x.key !== l.key ? [x] : parts.map((m, i) => { const c = { ...l, key: i ? newKey() : l.key, thickness: `${Number(m[1])} mm`, qty: m[2] }; if (!c.typed) { const p = lastFor(c); if (p) c.price = String(p.unit_price); } return c; }))));
    return true;
  }

  const subtotal = r2(lines.reduce((t, l) => t + lineTotal(l), 0));
  const total = r2(subtotal - n(discount) + n(extra));
  const bad = lines.some((l) => lineQty(l) <= 0 || l.price === "");
  const paid = payTotals(rows).paid;
  const submit = (again: boolean) => save.run(async (ok) => {
    const body = {
      kind: "purchase", date, location_id: place, supplier_id: supplier?.id ?? null, bill_no: bill, note, discount: discount || 0, extra_charges: extra || 0, extra_note: extraNote, attachment_ids: files.map((f) => f.id), confirm_duplicate: ok,
      lines: lines.map((l) => ({ material_id: l.m?.id ?? null, name: l.name, code: l.code, image: l.image, color: l.color, thickness: l.thickness, size: l.bySize ? "" : l.size, size_qty: l.bySize ? l.sizes : null, qty: l.bySize ? null : l.qty, unit: l.unit, unit_price: l.price, note: l.note })),
    };
    const e = initial ? await api<Entry>(`/entries/${initial.id}`, "PATCH", { ...body, updated_at: initial.updated_at }) : await api<Entry>("/entries", "POST", { ...body, payments: canPay ? payBody(rows) : [], client_key: key });
    if (again) { setKey(newKey()); setSupplier(null); setBill(""); setLines([]); setDiscount(""); setExtra(""); setExtraNote(""); setNote(""); setFiles([]); setRows([blankPay(setup)]); setFull(false); }
    onSaved(e, again);
  });

  return (
    <div className="space-y-5">
      <Card title="Purchase">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr]">
          <Group label="Supplier" hint={supplier?.due ? `Due from before: ${tk(supplier.due)}` : undefined}><SupplierPicker setup={setup} value={supplier} onPick={setSupplier} /></Group>
          <Field label="Purchase date" required><input type="date" className={field} value={date} max={today()} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="For" required><LocationSelect setup={setup} value={place} onChange={setPlace} type="factory" /></Field>
          <Field label="Bill / invoice no."><input className={field} value={bill} onChange={(e) => setBill(e.target.value)} /></Field>
        </div>
      </Card>

      <Card title="Materials" sub="Search by code or name. The picture, unit and last price come from the Material Master List.">
        <div className="space-y-3">
          {loading && <p className="text-sm text-slate-500">Loading the items…</p>}
          {lines.map((l, i) => <BuyRow key={l.key} l={l} i={i} setup={setup} reload={reload} set={(p) => set(l.key, p)} remove={() => setLines(lines.filter((x) => x.key !== l.key))} twin={(p) => twin(l, p)} quick={(t) => quick(l, t)} />)}
          <MaterialPicker setup={setup} reload={reload} onPick={add} />
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <Card title="Bill picture and note">
          <div className="space-y-4"><SlipInput files={files} onChange={setFiles} label="Upload the bill / money receipt" /><Field label="Note"><input className={field} value={note} onChange={(e) => setNote(e.target.value)} /></Field></div>
        </Card>
        <Card title="Purchase summary">
          <dl className="space-y-2.5 text-sm">
            <div className="flex justify-between"><dt className="text-slate-500">Total purchase ({lines.length} item{lines.length === 1 ? "" : "s"})</dt><dd className="font-semibold tabular-nums">{tk(subtotal)}</dd></div>
            <div className="flex items-center justify-between"><dt className="text-slate-500">Discount</dt><dd><NumInput className={`${small} w-32 text-right`} label="Discount" value={discount} onChange={setDiscount} placeholder="0" /></dd></div>
            <div className="flex items-center justify-between"><dt className="text-slate-500">Additional charges</dt><dd><NumInput className={`${small} w-32 text-right`} label="Additional charges" value={extra} onChange={setExtra} placeholder="0" /></dd></div>
            {n(extra) > 0 && <input className={`${small} w-full`} value={extraNote} placeholder="What the additional charge is for" aria-label="What the additional charge is for" onChange={(e) => setExtraNote(e.target.value)} />}
            <div className="flex justify-between border-t border-slate-200 pt-2.5 text-base"><dt className="font-bold">Grand total</dt><dd className="font-bold tabular-nums">{tk(total)}</dd></div>
            {!initial && <><div className="flex justify-between"><dt className="text-slate-500">Paid</dt><dd className="tabular-nums">{tk(paid)}</dd></div><div className="flex justify-between"><dt className="text-slate-500">Remaining due</dt><dd className="font-semibold tabular-nums text-rose-700">{tk(Math.max(0, r2(total - paid)))}</dd></div></>}
          </dl>
          <p className="mt-3 text-[11px] text-slate-500">Transport has its own entry, linked to this purchase.</p>
        </Card>
      </div>
      {!initial && <PaySection setup={setup} total={total} rows={rows} setRows={setRows} full={full} setFull={setFull} canPay={canPay} />}
      <SaveBar save={save} editing={!!initial} total={total} disabled={!lines.length || bad || total < 0 || !place || loading} onSave={submit} />
    </div>
  );
}

function BuyRow({ l, i, setup, reload, set, remove, twin, quick }: { l: BuyLine; i: number; setup: Setup; reload: () => Promise<unknown>; set: (p: Partial<BuyLine>) => void; remove: () => void; twin: (p: Partial<BuyLine>) => void; quick: (t: string) => boolean }) {
  const [short, setShort] = useState("");
  const [oops, setOops] = useState(false);
  const f = l.m?.fields ?? [];
  const color = f.includes("color") || !!l.color; const thick = f.includes("thickness") || !!l.thickness; const size = f.includes("size") || !!l.size;
  const base = l.m?.count_base === "pair" ? "pair" : "piece";
  const last = lastFor(l);
  const units = [...new Set([...(l.m?.units ?? [l.unit]), l.unit])];
  const sizes = useMemo(() => [...new Set([...(l.m?.sizes.length ? l.m.sizes : ["39", "40", "41", "42", "43", "44"]), ...Object.keys(l.sizes)])], [l.m, l.sizes]);
  const total = Object.values(l.sizes).reduce((t, v) => t + n(v), 0);
  return (
    <div className="rounded-xl border border-slate-200 p-3">
      <div className="flex items-start gap-3">
        <Thumb src={l.image} size={52} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-slate-900"><span className="mr-1 text-xs text-slate-400">{i + 1}.</span>{l.name} <span className="font-mono text-xs font-normal text-slate-500">{l.code}</span></p>
          <p className="text-xs text-slate-500">{l.m?.type_name}{l.m?.brand ? ` · ${l.m.brand}` : ""}{Object.values(l.m?.attributes ?? {}).map((v) => ` · ${v}`).join("")}{last ? ` · last ${tk(last.unit_price)} / ${last.unit}, ${dayText(last.date)}${last.supplier ? `, ${last.supplier}` : ""}` : ""}</p>
        </div>
        <p className="whitespace-nowrap text-right font-bold tabular-nums">{tk(lineTotal(l))}</p>
        <button type="button" aria-label={`Remove ${l.name}`} onClick={remove} className="text-slate-400 hover:text-rose-700">✕</button>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {color && <Field label="Color"><OptionInput list="color" placeholder="Choose" value={l.color} own={l.m?.colors} setup={setup} reload={reload} onChange={(v) => set({ color: v })} /></Field>}
        {thick && <Field label="Thickness"><OptionInput list="thickness" placeholder="Choose" value={l.thickness} own={l.m?.thicknesses} setup={setup} reload={reload} onChange={(v) => set({ thickness: v })} /></Field>}
        {size && !l.bySize && <Field label="Size"><OptionInput list="size" placeholder="All" value={l.size} own={l.m?.sizes} setup={setup} reload={reload} onChange={(v) => set({ size: v })} /></Field>}
        <Field label="Quantity" required>{l.bySize ? <p className={`${field} bg-slate-50 font-semibold tabular-nums`}>{num(lineQty(l))}</p> : <NumInput value={l.qty} onChange={(v) => set({ qty: v })} placeholder="0" />}</Field>
        <Field label="Unit"><select className={field} value={l.unit} onChange={(e) => set({ unit: e.target.value })}>{units.map((u) => <option key={u}>{u}</option>)}</select></Field>
        <Field label={`Price per ${l.unit}`} required><NumInput value={l.price} onChange={(v) => set({ price: v, typed: true })} placeholder="0" /></Field>
      </div>
      {l.bySize && (
        <div className="mt-3 rounded-lg bg-slate-50 p-3">
          <p className="mb-2 text-xs font-semibold text-slate-600">{base === "pair" ? "Pairs" : "Pieces"} per size <span className="font-normal text-slate-500">— {num(total)} {base}{total === 1 ? "" : "s"}{l.unit === "Dozen" ? ` = ${num(total / 12)} dozen` : ""}</span></p>
          <div className="flex flex-wrap gap-2">{sizes.map((s) => <label key={s} className="w-16 text-center text-xs text-slate-500">{s}<NumInput className={`${small} mt-0.5 w-full text-center`} label={`Size ${s}`} value={l.sizes[s] ?? ""} onChange={(v) => set({ sizes: { ...l.sizes, [s]: v } })} placeholder="0" /></label>)}</div>
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        {(size || l.m?.size_wise) && <button type="button" className={mini} onClick={() => set({ bySize: !l.bySize, qty: "" })}>{l.bySize ? "One quantity instead" : "Quantity size by size"}</button>}
        {color && <button type="button" className={mini} onClick={() => twin({ color: "" })}>+ Another color</button>}
        {thick && <button type="button" className={mini} onClick={() => twin({ thickness: "" })}>+ Another thickness</button>}
        {thick && !l.bySize && (
          <span className="flex items-center gap-1.5 text-slate-500">or type
            <input className={`${small} w-32`} value={short} placeholder="4/5, 3/4" aria-label="Thickness / quantity" onChange={(e) => { setShort(e.target.value); setOops(false); }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (quick(short)) setShort(""); else setOops(true); } }} onBlur={() => { if (short) { if (quick(short)) setShort(""); else setOops(true); } }} />
            <span className={oops ? "font-semibold text-rose-700" : ""}>{oops ? "Write it like 4/5" : `4/5 = 4 mm × 5 ${l.unit.toLowerCase()}`}</span>
          </span>
        )}
      </div>
    </div>
  );
}

// ── Machine purchase ────────────────────────────────────────────────────────

export function MachineForm({ setup, initial, onSaved, canPay }: FormProps) {
  const m = initial?.machine; const meta = initial?.meta ?? {};
  const [f, setF] = useState({
    machine_name: initial?.name ?? "", machine_code: "", brand: m?.brand ?? "", model: m?.model ?? "", serial: m?.serial ?? "", warranty: m?.warranty ?? "", warranty_until: m?.warranty_until ?? "", bill_no: initial?.bill_no ?? "", note: initial?.note ?? "",
    date: initial?.date ?? today(), location_id: initial?.location_id ?? firstPlace(setup, "factory"), quantity: String(meta.quantity ?? 1), purchase_price: meta.purchase_price ? String(meta.purchase_price) : "", installation_cost: meta.installation_cost ? String(meta.installation_cost) : "", transport_cost: meta.transport_cost ? String(meta.transport_cost) : "",
  });
  const [image, setImage] = useState<string | null>(m?.image ?? null);
  const [supplier, setSupplier] = useState<SupplierLite | null>(initial?.supplier ? { id: initial.supplier.id, name: initial.supplier.name } : null);
  const [files, setFiles] = useState<Slip[]>([]);
  const [rows, setRows] = useState<PayDraft[]>([blankPay(setup)]);
  const [full, setFull] = useState(!initial);
  const [key, setKey] = useState(newKey);
  const save = useSave();
  const set = (k: string, v: string) => setF((x) => ({ ...x, [k]: v }));
  const total = r2(n(f.quantity) * n(f.purchase_price) + n(f.installation_cost) + n(f.transport_cost));
  const submit = (again: boolean) => save.run(async (ok) => {
    const body = { kind: "machine", ...f, image, supplier_id: supplier?.id ?? null, party_name: supplier?.name ?? initial?.party_name ?? null, warranty_until: f.warranty_until || null, attachment_ids: files.map((x) => x.id), confirm_duplicate: ok };
    const e = initial ? await api<Entry>(`/entries/${initial.id}`, "PATCH", { ...body, updated_at: initial.updated_at }) : await api<Entry>("/entries", "POST", { ...body, payments: canPay ? payBody(rows) : [], client_key: key });
    if (again) { setKey(newKey()); setF((x) => ({ ...x, machine_name: "", machine_code: "", brand: "", model: "", serial: "", warranty: "", warranty_until: "", bill_no: "", note: "", quantity: "1", purchase_price: "", installation_cost: "", transport_cost: "" })); setImage(null); setFiles([]); setRows([blankPay(setup)]); setFull(true); }
    onSaved(e, again);
  });
  return (
    <div className="space-y-5">
      <Card title="Machine" sub="Saved as an investment (capital expenditure) and put on the asset list.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Machine name" required className="sm:col-span-2"><input className={field} value={f.machine_name} onChange={(e) => set("machine_name", e.target.value)} /></Field>
          {!initial && <Field label="Machine code" hint="Empty = next AST code"><input className={`${field} font-mono uppercase`} value={f.machine_code} onChange={(e) => set("machine_code", e.target.value)} /></Field>}
          <Group label="Picture"><PictureInput value={image} onChange={setImage} size={48} /></Group>
          <Field label="Brand"><input className={field} value={f.brand} onChange={(e) => set("brand", e.target.value)} /></Field>
          <Field label="Model"><input className={field} value={f.model} onChange={(e) => set("model", e.target.value)} /></Field>
          <Field label="Serial number"><input className={field} value={f.serial} onChange={(e) => set("serial", e.target.value)} /></Field>
          <Field label="Location" required><LocationSelect setup={setup} value={f.location_id} onChange={(v) => set("location_id", v)} type="factory" /></Field>
          <Group label="Supplier" className="sm:col-span-2"><SupplierPicker setup={setup} value={supplier} onPick={setSupplier} /></Group>
          <Field label="Purchase date" required><input type="date" className={field} value={f.date} max={today()} onChange={(e) => set("date", e.target.value)} /></Field>
          <Field label="Bill no."><input className={field} value={f.bill_no} onChange={(e) => set("bill_no", e.target.value)} /></Field>
        </div>
      </Card>
      <Card title="Cost">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          <Field label="Quantity"><NumInput value={f.quantity} onChange={(v) => set("quantity", v.replace(/\D/g, ""))} /></Field>
          <Field label="Price each" required><NumInput value={f.purchase_price} onChange={(v) => set("purchase_price", v)} placeholder="0" /></Field>
          <Field label="Installation cost"><NumInput value={f.installation_cost} onChange={(v) => set("installation_cost", v)} placeholder="0" /></Field>
          <Field label="Transport cost"><NumInput value={f.transport_cost} onChange={(v) => set("transport_cost", v)} placeholder="0" /></Field>
          <div><p className="mb-1 text-xs font-semibold text-slate-600">Total acquisition cost</p><p className="py-2 text-lg font-bold tabular-nums">{tk(total)}</p></div>
          <Field label="Warranty" className="col-span-2"><input className={field} value={f.warranty} placeholder="e.g. 1 year service" onChange={(e) => set("warranty", e.target.value)} /></Field>
          <Field label="Warranty until"><input type="date" className={field} value={f.warranty_until} onChange={(e) => set("warranty_until", e.target.value)} /></Field>
          <Field label="Note" className="col-span-2"><input className={field} value={f.note} onChange={(e) => set("note", e.target.value)} /></Field>
        </div>
        <div className="mt-4"><SlipInput files={files} onChange={setFiles} label="Upload the bill" /></div>
      </Card>
      {!initial && <PaySection setup={setup} total={total} rows={rows} setRows={setRows} full={full} setFull={setFull} canPay={canPay} />}
      <SaveBar save={save} editing={!!initial} total={total} disabled={!f.machine_name.trim() || total <= 0 || !f.location_id} onSave={submit} />
    </div>
  );
}

// ── Transport ───────────────────────────────────────────────────────────────

export function TransportForm({ setup, initial, onSaved, canPay, purchase }: FormProps & { purchase?: PurchaseLite }) {
  const meta = initial?.meta ?? {};
  const [f, setF] = useState({
    date: initial?.date ?? today(), location_id: initial?.location_id ?? firstPlace(setup, "factory"), receipt_no: initial?.bill_no ?? "", material_description: meta.material_description ?? "", packages: meta.packages ? String(meta.packages) : "",
    origin: meta.origin ?? "Dhaka", destination: meta.destination ?? "Chattogram", intercity: meta.intercity ? String(meta.intercity) : "", local: meta.local ? String(meta.local) : "", loading: meta.loading ? String(meta.loading) : "", additional: meta.additional ? String(meta.additional) : "", note: initial?.note ?? "",
  });
  const [company, setCompany] = useState<SupplierLite | null>(payeeOf(initial));
  const [links, setLinks] = useState<PurchaseLite[]>(initial?.purchases ?? (purchase ? [purchase] : []));
  const [landed, setLanded] = useState(meta.landed !== false);
  const [files, setFiles] = useState<Slip[]>([]);
  const [rows, setRows] = useState<PayDraft[]>([blankPay(setup)]);
  const [full, setFull] = useState(!initial);
  const [key, setKey] = useState(newKey);
  const save = useSave();
  const set = (k: string, v: string) => setF((x) => ({ ...x, [k]: v }));
  const total = r2(n(f.intercity) + n(f.local) + n(f.loading) + n(f.additional));
  const value = links.reduce((t, p) => t + p.total, 0);
  const submit = (again: boolean) => save.run(async (ok) => {
    const body = { kind: "transport", ...f, ...payeeBody(company), purchase_ids: links.map((p) => p.id), landed, attachment_ids: files.map((x) => x.id), confirm_duplicate: ok };
    const e = initial ? await api<Entry>(`/entries/${initial.id}`, "PATCH", { ...body, updated_at: initial.updated_at }) : await api<Entry>("/entries", "POST", { ...body, payments: canPay ? payBody(rows) : [], client_key: key });
    if (again) { setKey(newKey()); setF((x) => ({ ...x, receipt_no: "", material_description: "", packages: "", intercity: "", local: "", loading: "", additional: "", note: "" })); setLinks([]); setFiles([]); setRows([blankPay(setup)]); setFull(true); }
    onSaved(e, again);
  });
  return (
    <div className="space-y-5">
      <Card title="Transport" sub="Stage 1: the bus or transport company, e.g. Dhaka to Chattogram. Stage 2: from their counter to the factory.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Date" required><input type="date" className={field} value={f.date} max={today()} onChange={(e) => set("date", e.target.value)} /></Field>
          <Group label="Transport company" className="sm:col-span-2"><PayeePicker setup={setup} value={company} onChange={setCompany} placeholder="Type the company name" /></Group>
          <Field label="Receipt number"><input className={field} value={f.receipt_no} onChange={(e) => set("receipt_no", e.target.value)} /></Field>
          <Field label="Origin"><input className={field} value={f.origin} onChange={(e) => set("origin", e.target.value)} /></Field>
          <Field label="Destination"><input className={field} value={f.destination} onChange={(e) => set("destination", e.target.value)} /></Field>
          <Field label="Number of packages"><NumInput value={f.packages} onChange={(v) => set("packages", v.replace(/\D/g, ""))} /></Field>
          <Field label="For" required><LocationSelect setup={setup} value={f.location_id} onChange={(v) => set("location_id", v)} type="factory" /></Field>
          <Group label="Purchases it carried" className="sm:col-span-2 lg:col-span-4" hint="One receipt can carry several purchases."><PurchasePicker values={links} onChange={setLinks} /></Group>
          <Field label="Material description" className="sm:col-span-2 lg:col-span-4"><input className={field} value={f.material_description} onChange={(e) => set("material_description", e.target.value)} /></Field>
        </div>
      </Card>
      <Card title="Cost">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          <Field label="Intercity cost (stage 1)"><NumInput value={f.intercity} onChange={(v) => set("intercity", v)} placeholder="0" /></Field>
          <Field label="Local cost (stage 2)"><NumInput value={f.local} onChange={(v) => set("local", v)} placeholder="0" /></Field>
          <Field label="Loading / unloading"><NumInput value={f.loading} onChange={(v) => set("loading", v)} placeholder="0" /></Field>
          <Field label="Additional charge"><NumInput value={f.additional} onChange={(v) => set("additional", v)} placeholder="0" /></Field>
          <div><p className="mb-1 text-xs font-semibold text-slate-600">Total transport</p><p className="py-2 text-lg font-bold tabular-nums">{tk(total)}</p></div>
        </div>
        <div className="mt-4 space-y-4">
          {links.length > 0 && <div><Check checked={landed} onChange={setLanded}>Show it in the landed cost of the linked purchase{links.length > 1 ? "s" : ""}</Check>{landed && total > 0 && value > 0 && <p className="mt-1 text-xs text-slate-500">{links.map((p) => `${p.expense_no}: + ${tk(r2((total * p.total) / value))}`).join(" · ")} (shared by purchase value). It is counted once, as transport.</p>}</div>}
          <Field label="Note"><input className={field} value={f.note} onChange={(e) => set("note", e.target.value)} /></Field>
          <SlipInput files={files} onChange={setFiles} label="Upload the transport receipt" />
        </div>
      </Card>
      {!initial && <PaySection setup={setup} total={total} rows={rows} setRows={setRows} full={full} setFull={setFull} canPay={canPay} />}
      <SaveBar save={save} editing={!!initial} total={total} disabled={total <= 0 || !f.location_id} onSave={submit} />
    </div>
  );
}

export { monthText };
