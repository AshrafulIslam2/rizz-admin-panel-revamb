"use client";

import Link from "next/link";
import { use, useMemo, useRef, useState } from "react";
import { type Kit, WithSetup } from "@/components/expenses/frame";
import { PaymentModal } from "@/components/expenses/pay";
import { type EmployeeLite, EmployeePicker, type SupplierLite, SupplierPicker } from "@/components/expenses/pickers";
import { PrintStyle, SheetHead, printAs } from "@/components/expenses/print";
import { Cards, type Report, ReportTable } from "@/components/expenses/report-view";
import { Card, ErrorBox, Field, Group, Page, Skeleton, field, headBtn, headPrimary, mini, small } from "@/components/expenses/ui";
import { EXP, query, timeText, useDebounced, useLoad } from "@/lib/expenses";

type Item = { key: string; label: string; group: string; about: string };
const PERIODS: [string, string][] = [["today", "Today"], ["yesterday", "Yesterday"], ["this_week", "This Week"], ["last_week", "Last Week"], ["this_month", "This Month"], ["last_month", "Last Month"], ["last_3_months", "Last 3 Months"], ["last_6_months", "Last 6 Months"], ["this_year", "This Year"], ["last_year", "Last Year"], ["all", "All Time"], ["custom", "Custom Date Range"]];
const BASIS = ["detailed", "summary", "daily", "weekly", "monthly", "yearly", "category"];
/** The period that makes sense when a report is opened. */
const START: Record<string, string> = { monthly: "this_year", yearly: "all", weekly: "last_3_months", due: "all", supplier_due: "all", machine: "this_year", capital: "this_year", bonus: "this_year", price_history: "last_6_months" };

export default function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = use(searchParams);
  return <WithSetup title="Expense Reports">{(kit) => <Reports {...kit} start={Object.fromEntries(Object.entries(q).filter(([, v]) => v)) as Record<string, string>} />}</WithSetup>;
}

function Reports({ setup, can, start }: Kit & { start: Record<string, string> }) {
  const { data: list } = useLoad<Item[]>("/reports");
  const [type, setType] = useState(start.type ?? "summary");
  const [q, setQ] = useState<Record<string, string>>(() => { const { type: t, ...rest } = start; return { ...rest, preset: rest.preset ?? (rest.from ? "custom" : START[t ?? "summary"] ?? "this_month") }; });
  const [more, setMore] = useState(false);
  const [supplier, setSupplier] = useState<SupplierLite | null>(null);
  const [employee, setEmployee] = useState<EmployeeLite | null>(null);
  const [payment, setPayment] = useState<string | null>(null);
  const set = (p: Record<string, string>) => setQ((x) => ({ ...x, ...p }));
  const typed = useDebounced(`${q.material ?? ""}|${q.material_code ?? ""}`, 350).split("|");
  const params = useMemo(() => query({ ...q, material: typed[0], material_code: typed[1], ...(q.preset === "custom" ? {} : { from: "", to: "" }), basis: BASIS.includes(type) ? q.basis : "" }), [q, typed[0], typed[1], type]); // eslint-disable-line react-hooks/exhaustive-deps
  const { data: r, error, busy, reload } = useLoad<Report>(`/reports/${type}${params}`);
  const file = (format: string) => `${EXP}/reports/${type}/export${params}${params ? "&" : "?"}format=${format}`;
  const landscape = !!r?.tables.some((t) => t.cols.length > 7);
  const name = `RIZZ-${type.replace(/_/g, "-")}-${r?.period.replace(/[^\w]+/g, "-") ?? ""}`;
  const groups = [...new Set((list ?? []).map((x) => x.group))];
  const filterCount = ["location_type", "location_id", "category_id", "subcategory_id", "supplier_id", "employee_id", "material", "material_code", "color", "thickness", "method", "account_id", "pay_status"].filter((k) => q[k]).length;
  const cat = setup.categories.find((c) => c.id === q.category_id);
  // Some reports open on their own period (dues: all time). Going on to another one brings the chosen period back.
  const chosen = useRef<string | null>(null);
  const open = (key: string) => {
    setType(key);
    if (START[key] && q.preset !== "custom") { chosen.current ??= q.preset; set({ preset: START[key] }); }
    else if (!START[key] && chosen.current) { set({ preset: chosen.current }); chosen.current = null; }
  };
  return (
    <>
      <PrintStyle landscape={landscape} />
      <Page wide title="Expense Reports" sub="Every report comes from the same entries, so the totals always match."
        actions={<>{can("payroll") && <Link href="/expenses/reports/monthly" className={headPrimary}>Monthly Expense Sheet</Link>}<button type="button" className={headBtn} disabled={!r} onClick={() => printAs(name)}>Print</button><button type="button" className={headBtn} disabled={!r} onClick={() => printAs(name)} title="In the print window choose “Save as PDF”">PDF</button><a className={headBtn} href={file("xlsx")}>Excel</a><a className={headBtn} href={file("csv")}>CSV</a></>}>
        <div className="grid gap-5 xl:grid-cols-[250px_1fr] print:block">
          <nav className="print:hidden" aria-label="Reports">
            <select className={`${field} xl:hidden`} aria-label="Report" value={type} onChange={(e) => open(e.target.value)}>{groups.map((g) => <optgroup key={g} label={g}>{(list ?? []).filter((x) => x.group === g).map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</optgroup>)}</select>
            <Card className="hidden xl:block" flush><div className="max-h-[80vh] overflow-y-auto p-2">{!list && <Skeleton rows={10} />}{groups.map((g) => <div key={g} className="mb-2"><p className="px-3 pb-1 pt-2 text-[11px] font-semibold text-slate-400">{g}</p>{(list ?? []).filter((x) => x.group === g).map((x) => <button key={x.key} type="button" title={x.about} aria-current={x.key === type} onClick={() => open(x.key)} className={`block w-full rounded-lg px-3 py-1.5 text-left text-sm ${x.key === type ? "bg-slate-900 font-semibold text-white" : "text-slate-700 hover:bg-slate-100"}`}>{x.label.replace(/ Report$/, "")}</button>)}</div>)}</div></Card>
          </nav>
          <div className="min-w-0 space-y-4 print:space-y-0">
            <Card className="print:hidden">
              <div className="flex flex-wrap items-end gap-3">
                <Field label="Period"><select className={small} value={q.preset} onChange={(e) => { chosen.current = null; set({ preset: e.target.value }); }}>{PERIODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
                {q.preset === "custom" && <><Field label="From"><input type="date" className={small} value={q.from ?? ""} onChange={(e) => set({ from: e.target.value })} /></Field><Field label="To"><input type="date" className={small} value={q.to ?? ""} onChange={(e) => set({ to: e.target.value })} /></Field></>}
                <Field label="Factory / showroom"><select className={small} value={q.location_id ? `id:${q.location_id}` : q.location_type ?? ""} onChange={(e) => set(e.target.value.startsWith("id:") ? { location_id: e.target.value.slice(3), location_type: "" } : { location_type: e.target.value, location_id: "" })}><option value="">Both</option><option value="factory">Factory</option><option value="showroom">Showroom</option><option value="other">Other</option>{setup.locations.length > 3 && setup.locations.map((l) => <option key={l.id} value={`id:${l.id}`}>— {l.name}</option>)}</select></Field>
                {BASIS.includes(type) && <Field label="Count by"><select className={small} value={q.basis ?? "expense"} onChange={(e) => set({ basis: e.target.value })}><option value="expense">Expense date (what it cost)</option><option value="payment">Payment date (cash out)</option></select></Field>}
                <button type="button" className={`${mini} mb-0.5`} aria-expanded={more} onClick={() => setMore(!more)}>{more ? "Fewer filters" : `More filters${filterCount ? ` (${filterCount})` : ""}`}</button>
                {filterCount > 0 && <button type="button" className="mb-1.5 text-xs font-semibold text-rose-700 hover:underline" onClick={() => { setSupplier(null); setEmployee(null); setQ({ preset: q.preset, from: q.from ?? "", to: q.to ?? "", basis: q.basis ?? "" }); }}>Clear filters</button>}
                {busy && <span className="mb-1.5 text-xs text-slate-400">Updating…</span>}
              </div>
              {more && (
                <div className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label="Category"><select className={field} value={q.category_id ?? ""} onChange={(e) => set({ category_id: e.target.value, subcategory_id: "" })}><option value="">All</option>{setup.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
                  <Field label="Subcategory"><select className={field} value={q.subcategory_id ?? ""} disabled={!cat?.children.length} onChange={(e) => set({ subcategory_id: e.target.value })}><option value="">All</option>{cat?.children.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
                  <Group label="Supplier"><SupplierPicker setup={setup} value={supplier} canAdd={false} onPick={(s) => { setSupplier(s); set({ supplier_id: s?.id ?? "" }); }} /></Group>
                  {can("payroll") && <Group label="Employee"><EmployeePicker value={employee} onPick={(e) => { setEmployee(e); set({ employee_id: e?.id ?? "" }); }} /></Group>}
                  <Field label="Material name"><input className={field} value={q.material ?? ""} onChange={(e) => set({ material: e.target.value })} /></Field>
                  <Field label="Material code"><input className={field} value={q.material_code ?? ""} onChange={(e) => set({ material_code: e.target.value })} /></Field>
                  <Field label="Color"><select className={field} value={q.color ?? ""} onChange={(e) => set({ color: e.target.value })}><option value="">All</option>{(setup.lists.color ?? []).map((o) => <option key={o.id}>{o.value}</option>)}</select></Field>
                  <Field label="Thickness"><select className={field} value={q.thickness ?? ""} onChange={(e) => set({ thickness: e.target.value })}><option value="">All</option>{(setup.lists.thickness ?? []).map((o) => <option key={o.id}>{o.value}</option>)}</select></Field>
                  <Field label="Payment method"><select className={field} value={q.method ?? ""} onChange={(e) => set({ method: e.target.value })}><option value="">All</option>{setup.methods.map((m) => <option key={m.code} value={m.code}>{m.name}</option>)}</select></Field>
                  <Field label="Payment account"><select className={field} value={q.account_id ?? ""} onChange={(e) => set({ account_id: e.target.value })}><option value="">All</option>{setup.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
                  <Field label="Payment status"><select className={field} value={q.pay_status ?? ""} onChange={(e) => set({ pay_status: e.target.value })}><option value="">All</option><option value="outstanding">Not fully paid</option><option value="due">Due</option><option value="partial">Partial Paid</option><option value="paid">Paid</option></select></Field>
                </div>
              )}
            </Card>
            {error && <ErrorBox>{error}</ErrorBox>}
            {!r && !error && <Skeleton rows={9} />}
            {r && (
              <article className={`sheet space-y-5 rounded-2xl border border-slate-200 bg-white p-5 print:space-y-3 ${busy ? "opacity-60" : ""}`}>
                <SheetHead title={r.title} company={r.company} lines={[<b key="p">{r.period}</b>, r.basis === "payment" && BASIS.includes(type) ? "By payment date" : null, ...r.filters, `Generated by ${r.generated_by}, ${timeText(r.generated_at)}`]} />
                <Cards cards={r.cards} />
                {r.tables.map((t) => <ReportTable key={t.key} t={t} onPay={setPayment} />)}
                {r.notes.length > 0 && <ul className="space-y-0.5 text-xs text-slate-500 print:text-[7pt]">{r.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
              </article>
            )}
          </div>
        </div>
      </Page>
      {payment && <PaymentModal id={payment} setup={setup} can={can} onClose={() => setPayment(null)} onChanged={reload} />}
    </>
  );
}
