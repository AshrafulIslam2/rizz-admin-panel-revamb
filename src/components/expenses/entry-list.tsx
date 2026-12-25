"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { type EntryRow, KIND_TEXT, type Permission, type Setup, api, dayText, num, query, thisMonth, tk, useDebounced, useLoad, useSave } from "@/lib/expenses";
import { CancelModal, PayEntryModal } from "./pay";
import { type EmployeeLite, EmployeePicker, SlipViewer, type SupplierLite, SupplierPicker } from "./pickers";
import { Card, Empty, ErrorBox, Field, Group, Menu, Pager, Pill, PlaceTag, SaveNotice, Skeleton, StatusPill, Table, Thumb, field, mini, small, td, tdn } from "./ui";

type Q = Record<string, string>;
export type ListData = { rows: EntryRow[]; total: number; page: number; pages: number; pending: number; sums: { total: number; settled: number; due: number } };

const PERIODS = [
  { key: "this_month", label: "This month" }, { key: "last_month", label: "Last month" }, { key: "today", label: "Today" }, { key: "yesterday", label: "Yesterday" }, { key: "this_week", label: "This week" }, { key: "last_week", label: "Last week" },
  { key: "last_3_months", label: "Last 3 months" }, { key: "this_year", label: "This year" }, { key: "last_year", label: "Last year" }, { key: "all", label: "All time" }, { key: "month", label: "A month…" }, { key: "year", label: "A year…" }, { key: "custom", label: "Choose dates…" },
];

/** Period, status, place, search — and the rest behind "More filters". */
function Filters({ q, set, setup, show, can }: { q: Q; set: (patch: Q) => void; setup: Setup; show: { kind?: boolean; place?: boolean; category?: string; employee?: boolean }; can: (p: Permission) => boolean }) {
  const [more, setMore] = useState(false);
  const [supplier, setSupplier] = useState<SupplierLite | null>(null);
  const [employee, setEmployee] = useState<EmployeeLite | null>(null);
  const extra = ["category_id", "supplier_id", "employee_id", "material", "material_code", "color", "thickness", "method", "account_id"].filter((k) => q[k]).length;
  const cats = setup.categories.filter((c) => !show.category || c.group === show.category);
  const years = Array.from({ length: 6 }, (_, i) => String(Number(thisMonth().slice(0, 4)) - i));
  const period = q.period ?? "this_month";
  return (
    <div className="space-y-3 border-b border-slate-100 px-5 py-4">
      <div className="flex flex-wrap items-center gap-2">
        <input className={`${small} min-w-[200px] flex-1`} value={q.search ?? ""} placeholder="Search ID, name, supplier, bill no., material code" aria-label="Search" onChange={(e) => set({ search: e.target.value })} />
        <select className={small} aria-label="Period" value={period} onChange={(e) => set({ period: e.target.value, ...(e.target.value === "month" ? { month_of: q.month_of || thisMonth() } : {}), ...(e.target.value === "year" ? { year: q.year || years[0] } : {}) })}>{PERIODS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}</select>
        {period === "month" && <input type="month" aria-label="Month" className={small} value={q.month_of ?? thisMonth()} onChange={(e) => set({ month_of: e.target.value })} />}
        {period === "year" && <select className={small} aria-label="Year" value={q.year ?? years[0]} onChange={(e) => set({ year: e.target.value })}>{years.map((y) => <option key={y}>{y}</option>)}</select>}
        {period === "custom" && <><input type="date" aria-label="From" className={small} value={q.from ?? ""} onChange={(e) => set({ from: e.target.value })} /><input type="date" aria-label="To" className={small} value={q.to ?? ""} onChange={(e) => set({ to: e.target.value })} /></>}
        <select className={small} aria-label="Payment status" value={q.state ?? ""} onChange={(e) => set({ state: e.target.value })}><option value="">Any status</option><option value="outstanding">Not fully paid</option><option value="due">Due</option><option value="partial">Partial Paid</option><option value="paid">Paid</option><option value="pending">Needs approval</option><option value="void">Cancelled</option></select>
        {show.place && <select className={small} aria-label="Location" value={q.location_id ? `id:${q.location_id}` : q.location_type ?? ""} onChange={(e) => set(e.target.value.startsWith("id:") ? { location_id: e.target.value.slice(3), location_type: "" } : { location_type: e.target.value, location_id: "" })}><option value="">Factory and showroom</option><option value="factory">Factory</option><option value="showroom">Showroom</option><option value="other">Other</option>{setup.locations.length > 3 && setup.locations.map((l) => <option key={l.id} value={`id:${l.id}`}>— {l.name}</option>)}</select>}
        {show.kind && <select className={small} aria-label="Kind" value={q.kind ?? ""} onChange={(e) => set({ kind: e.target.value })}><option value="">All kinds</option>{["expense", "purchase", "machine", "transport", ...(can("payroll") ? ["salary", "bonus"] : [])].map((k) => <option key={k} value={k}>{KIND_TEXT[k]}</option>)}</select>}
        <button type="button" className={mini} aria-expanded={more} onClick={() => setMore(!more)}>{more ? "Fewer filters" : `More filters${extra ? ` (${extra})` : ""}`}</button>
        {(extra > 0 || q.search || q.state || q.location_type || q.location_id) && <button type="button" className="text-xs font-semibold text-rose-700 hover:underline" onClick={() => { setSupplier(null); setEmployee(null); set({ search: "", state: "", location_type: "", location_id: "", kind: "", category_id: "", supplier_id: "", employee_id: "", material: "", material_code: "", color: "", thickness: "", method: "", account_id: "" }); }}>Clear</button>}
      </div>
      {more && (
        <div className="grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Category"><select className={field} value={q.category_id ?? ""} onChange={(e) => set({ category_id: e.target.value })}><option value="">All</option>{cats.map((c) => [<option key={c.id} value={c.id}>{c.name}</option>, ...c.children.map((s) => <option key={s.id} value={s.id}>— {s.name}</option>)])}</select></Field>
          <Group label="Supplier"><SupplierPicker setup={setup} value={supplier} canAdd={false} onPick={(s) => { setSupplier(s); set({ supplier_id: s?.id ?? "" }); }} /></Group>
          {show.employee !== false && can("payroll") && <Group label="Employee"><EmployeePicker value={employee} onPick={(e) => { setEmployee(e); set({ employee_id: e?.id ?? "" }); }} /></Group>}
          <Field label="Material"><input className={field} value={q.material ?? ""} placeholder="Leather, Sole …" onChange={(e) => set({ material: e.target.value })} /></Field>
          <Field label="Material code"><input className={field} value={q.material_code ?? ""} placeholder="SL-001" onChange={(e) => set({ material_code: e.target.value })} /></Field>
          <Field label="Color"><select className={field} value={q.color ?? ""} onChange={(e) => set({ color: e.target.value })}><option value="">All</option>{(setup.lists.color ?? []).map((o) => <option key={o.id}>{o.value}</option>)}</select></Field>
          <Field label="Thickness"><select className={field} value={q.thickness ?? ""} onChange={(e) => set({ thickness: e.target.value })}><option value="">All</option>{(setup.lists.thickness ?? []).map((o) => <option key={o.id}>{o.value}</option>)}</select></Field>
          <Field label="Paid by"><select className={field} value={q.method ?? ""} onChange={(e) => set({ method: e.target.value })}><option value="">Any method</option>{setup.methods.map((m) => <option key={m.code} value={m.code}>{m.name}</option>)}</select></Field>
          <Field label="From account"><select className={field} value={q.account_id ?? ""} onChange={(e) => set({ account_id: e.target.value })}><option value="">Any account</option>{setup.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
        </div>
      )}
    </div>
  );
}

/** What the screen chose, as the backend's query. */
export function toQuery(q: Q): Q {
  const { period = "this_month", state, year, month_of, from, to, ...rest } = q;
  const out: Q = { ...rest };
  if (period === "month") out.month_of = month_of || thisMonth();
  else if (period === "year") { out.preset = "custom"; out.from = `${year || thisMonth().slice(0, 4)}-01-01`; out.to = `${year || thisMonth().slice(0, 4)}-12-31`; }
  else if (period === "custom") { out.preset = "custom"; out.from = from ?? ""; out.to = to ?? ""; }
  else out.preset = period;
  if (state === "void") out.status = "void"; else if (state === "pending") out.approval = "pending"; else if (state) out.pay_status = state;
  return out;
}

export function EntryList({ setup, can, base, initial, show = {}, onData, refresh, head }: {
  setup: Setup; can: (p: Permission) => boolean; base: Q; initial?: Q; show?: { kind?: boolean; place?: boolean; category?: string; employee?: boolean; materials?: boolean }; onData?: (d: ListData) => void; refresh?: number; head?: React.ReactNode;
}) {
  const [q, setQ] = useState<Q>({ period: "this_month", ...initial });
  const [page, setPage] = useState(1);
  const search = useDebounced(q.search ?? "", 300);
  const material = useDebounced(q.material ?? "", 300);
  const code = useDebounced(q.material_code ?? "", 300);
  const path = useMemo(() => `/entries${query({ ...toQuery({ ...q, search, material, material_code: code }), ...base, page, per: 30 })}`, [q, search, material, code, base, page]);
  const { data, error, busy, reload } = useLoad<ListData>(path);
  const [pay, setPay] = useState<EntryRow | null>(null);
  const [cancel, setCancel] = useState<EntryRow | null>(null);
  const [slip, setSlip] = useState<{ id: string; filename: string; mime: string } | null>(null);
  const [slips, setSlips] = useState<EntryRow | null>(null);
  const approve = useSave();
  useEffect(() => { if (data) onData?.(data); }, [data, onData]);
  useEffect(() => { if (refresh) void reload(); }, [refresh, reload]);
  const done = () => { setPay(null); setCancel(null); void reload(); };

  return (
    <Card flush>
      {head}
      <Filters q={q} set={(p) => { setQ((x) => ({ ...x, ...p })); setPage(1); }} setup={setup} show={{ place: !base.location_type, ...show }} can={can} />
      {data && (
        <div className="flex flex-wrap gap-x-6 gap-y-1 border-b border-slate-100 px-5 py-3 text-sm">
          <span className="text-slate-500">Total <b className="tabular-nums text-slate-900">{tk(data.sums.total)}</b></span>
          <span className="text-slate-500">Paid <b className="tabular-nums text-emerald-700">{tk(data.sums.settled)}</b></span>
          <span className="text-slate-500">Due <b className="tabular-nums text-rose-700">{tk(data.sums.due)}</b></span>
          {busy && <span className="text-slate-400">Updating…</span>}
        </div>
      )}
      {error && <div className="p-5"><ErrorBox>{error}</ErrorBox></div>}
      <div className="px-5 pt-3 empty:hidden"><SaveNotice save={approve} /></div>
      {!data && !error && <div className="p-5"><Skeleton rows={6} /></div>}
      {data && (
        <>
          <Table tight heads={["ID", "Date", show.materials ? "Materials" : "Expense", "Category", "Location", "Supplier / employee", { label: "Total", right: true }, { label: "Paid", right: true }, { label: "Due", right: true }, "Status", "Slip", ""]}
            empty={data.rows.length === 0 ? <Empty>No entries match. Try another period or clear the filters.</Empty> : undefined}>
            {data.rows.map((e) => (
              <tr key={e.id} className={`hover:bg-slate-50/70 ${e.status === "void" ? "text-slate-400" : ""}`}>
                <td className={`${td} whitespace-nowrap`}><Link href={`/expenses/entry/${e.id}`} className="font-mono text-xs font-semibold text-teal-800 hover:underline">{e.expense_no}</Link></td>
                <td className={`${td} whitespace-nowrap text-xs`}>{dayText(e.date)}</td>
                <td className={`${td} min-w-[170px]`}>
                  {show.materials && e.lines?.length ? (
                    <div className="space-y-1.5">
                      {e.lines.slice(0, 3).map((l, i) => <div key={i} className="flex items-center gap-2"><Thumb src={l.image} size={28} /><span className="min-w-0 text-xs"><b>{l.name}</b>{l.color || l.thickness ? ` ${[l.color, l.thickness].filter(Boolean).join(" ")}` : ""} <span className="font-mono text-slate-500">{l.code}</span><span className="block text-slate-500">{num(l.qty)} {l.unit}</span></span></div>)}
                      {(e.line_count ?? 0) > 3 && <Link href={`/expenses/entry/${e.id}`} className="text-xs font-semibold text-teal-700">+ {(e.line_count ?? 0) - 3} more</Link>}
                    </div>
                  ) : <><Link href={`/expenses/entry/${e.id}`} className="font-medium hover:underline">{e.name}</Link></>}
                </td>
                <td className={`${td} text-xs text-slate-600`}>{e.category_name}{e.subcategory_name && e.kind === "expense" ? ` › ${e.subcategory_name}` : ""}</td>
                <td className={td}><PlaceTag type={e.location_type} name={e.location_name} /></td>
                <td className={`${td} text-xs`}>{e.supplier_id ? <Link className="hover:underline" href={`/expenses/suppliers/${e.supplier_id}`}>{e.party_name}</Link> : e.employee_id ? <Link className="hover:underline" href={`/expenses/employees/${e.employee_id}`}>{e.party_name}</Link> : e.party_name ?? "—"}{e.bill_no && <span className="block text-[11px] text-slate-500">Bill {e.bill_no}</span>}</td>
                <td className={`${tdn} font-semibold ${e.status === "void" ? "line-through" : ""}`}>{tk(e.total)}</td>
                <td className={tdn}>{tk(e.settled)}</td>
                <td className={`${tdn} ${e.due > 0 && e.status === "active" ? "font-semibold text-rose-700" : ""}`}>{e.status === "void" ? "—" : tk(e.due)}</td>
                <td className={td}><StatusPill e={e} /></td>
                <td className={td}>{e.attachments?.length ? <button type="button" className={mini} onClick={() => (e.attachments!.length === 1 ? setSlip(e.attachments![0]) : setSlips(e))} title="Open the slip">{e.attachments.length} file{e.attachments.length === 1 ? "" : "s"}</button> : <span className="text-xs text-slate-300">—</span>}</td>
                <td className={`${td} whitespace-nowrap text-right`}>
                  <span className="inline-flex items-center gap-1.5">
                    {e.approval === "pending" && e.status === "active" && can("approve") && <button type="button" className={`${mini} border-sky-300 bg-sky-50 text-sky-800`} disabled={approve.busy} onClick={() => approve.run(async () => { await api("/entries/approve", "POST", { ids: [e.id] }); done(); })}>Approve</button>}
                    {e.status === "active" && e.approval === "approved" && e.due > 0 && can("pay") && <button type="button" className={`${mini} border-teal-300 bg-teal-50 text-teal-800`} onClick={() => setPay(e)}>Pay</button>}
                    <Menu items={[
                      { label: "View", href: `/expenses/entry/${e.id}` },
                      e.status === "active" && ["expense", "purchase", "machine", "transport"].includes(e.kind) && can("edit") && (e.approval === "pending" || can("approve")) && { label: "Edit", href: `/expenses/entry/${e.id}/edit` },
                      { label: "Payment history", href: `/expenses/entry/${e.id}#payments` },
                      !!e.attachments?.length && { label: "Download slip", onClick: () => (e.attachments!.length === 1 ? setSlip(e.attachments![0]) : setSlips(e)) },
                      { label: "Print / PDF", href: `/expenses/entry/${e.id}?print=1` },
                      e.kind === "salary" && { label: "Open salary sheet", href: `/expenses/salary?month=${e.month}` },
                      e.status === "active" && e.kind !== "salary" && (can("approve") || (e.approval === "pending" && can("edit"))) && { label: "Cancel entry", danger: true, onClick: () => setCancel(e) },
                    ]} />
                  </span>
                </td>
              </tr>
            ))}
          </Table>
          <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
        </>
      )}
      {pay && <PayEntryModal entry={pay} setup={setup} onClose={() => setPay(null)} onDone={done} />}
      {cancel && <CancelModal entry={cancel} onClose={() => setCancel(null)} onDone={done} />}
      {slip && <SlipViewer file={slip} onClose={() => setSlip(null)} />}
      {slips && <SlipList entry={slips} onClose={() => setSlips(null)} onOpen={(f) => { setSlips(null); setSlip(f); }} />}
    </Card>
  );
}

function SlipList({ entry, onClose, onOpen }: { entry: EntryRow; onClose: () => void; onOpen: (f: any) => void }) {
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/50 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-label={`Slips of ${entry.expense_no}`} className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
        <p className="mb-3 text-sm font-bold">Slips of {entry.expense_no}</p>
        <ul className="space-y-2">{entry.attachments!.map((f) => <li key={f.id}><button type="button" onClick={() => onOpen(f)} className="w-full truncate rounded-lg border border-slate-200 px-3 py-2 text-left text-sm hover:border-teal-500">{f.filename} <Pill>{f.entity === "payment" ? "Payment" : "Receipt"}</Pill></button></li>)}</ul>
        <button type="button" className={`${mini} mt-4`} onClick={onClose}>Close</button>
      </div>
    </div>
  );
}

