"use client";

import Link from "next/link";
import { useState } from "react";
import { type Kit, WithSetup } from "@/components/expenses/frame";
import { SupplierPayModal } from "@/components/expenses/pay";
import { SupplierForm } from "@/components/expenses/pickers";
import { Card, Empty, ErrorBox, Page, Pill, Skeleton, Stat, Table, headBtn, headPrimary, mini, small, td, tdn } from "@/components/expenses/ui";
import { dayText, query, tk, useDebounced, useLoad } from "@/lib/expenses";

export default function SuppliersPage() {
  return <WithSetup title="Supplier Management">{(kit) => <Suppliers {...kit} />}</WithSetup>;
}

function Suppliers({ setup, can }: Kit) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [state, setState] = useState("active");
  const { data, error, reload } = useLoad<any>(`/suppliers${query({ search: useDebounced(search), category, active: state === "active" || state === "due" ? "true" : state === "inactive" ? "false" : "", due: state === "due" ? "true" : "", sort: state === "due" ? "due" : "" })}`);
  const [form, setForm] = useState<any>(null);
  const [pay, setPay] = useState<any>(null);
  return (
    <Page wide title="Supplier Management" sub="Shared with the finished-goods Purchase Orders. Those have their own balance on the Purchase Orders page."
      actions={<><Link className={headBtn} href="/expenses/reports?type=supplier_ledger&preset=all">Ledger report</Link>{can("add") && <button type="button" className={headPrimary} onClick={() => setForm({})}>+ New supplier</button>}</>}>
      {data && <div className="grid grid-cols-2 gap-3 lg:grid-cols-5"><Stat label="Total purchase" value={tk(data.totals.purchased)} /><Stat label="Total paid" value={tk(data.totals.paid)} /><Stat label="Outstanding due" tone="bad" value={tk(data.totals.due)} /><Stat label="Advance held by suppliers" value={tk(data.totals.advance)} /><Stat label="Opening due (from before)" value={tk(data.totals.opening_due)} /></div>}
      <Card flush>
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-5 py-4">
          <input className={`${small} min-w-[220px] flex-1`} value={search} placeholder="Name, company, phone or address" aria-label="Search" onChange={(e) => setSearch(e.target.value)} />
          <select className={small} aria-label="Sells" value={category} onChange={(e) => setCategory(e.target.value)}><option value="">All materials</option>{[...setup.material_groups.map((g) => g.name), "Machine & Asset", "Transport"].map((g) => <option key={g}>{g}</option>)}</select>
          <select className={small} aria-label="Show" value={state} onChange={(e) => setState(e.target.value)}><option value="active">Active</option><option value="due">With due, largest first</option><option value="inactive">Inactive</option><option value="all">All</option></select>
        </div>
        {error && <div className="p-5"><ErrorBox>{error}</ErrorBox></div>}
        {!data && !error && <div className="p-5"><Skeleton /></div>}
        {data && (
          <Table heads={["Supplier", "Phone", "Sells", { label: "Purchased", right: true }, { label: "Paid", right: true }, { label: "Due", right: true }, { label: "Advance", right: true }, "Last purchase", ""]} empty={data.rows.length === 0 ? <Empty>No supplier matches.</Empty> : undefined}>
            {data.rows.map((s: any) => (
              <tr key={s.id} className={`hover:bg-slate-50/70 ${s.active ? "" : "opacity-50"}`}>
                <td className={td}><Link href={`/expenses/suppliers/${s.id}`} className="font-semibold text-teal-800 hover:underline">{s.name}</Link>{s.company_name && <span className="block text-xs text-slate-500">{s.company_name}</span>}{!s.active && <Pill>Inactive</Pill>}</td>
                <td className={`${td} whitespace-nowrap text-xs`}>{s.phone ?? "—"}</td>
                <td className={`${td} max-w-[220px] text-xs text-slate-600`}>{s.material_categories.join(", ") || "—"}</td>
                <td className={tdn}>{tk(s.purchased)}<span className="block text-xs text-slate-500">{s.entries} entr{s.entries === 1 ? "y" : "ies"}</span></td>
                <td className={tdn}>{tk(s.paid)}</td>
                <td className={`${tdn} ${s.due > 0 ? "font-bold text-rose-700" : ""}`}>{tk(s.due)}</td>
                <td className={`${tdn} ${s.advance > 0 ? "font-semibold text-teal-700" : ""}`}>{tk(s.advance)}</td>
                <td className={`${td} whitespace-nowrap text-xs`}>{dayText(s.last_purchase)}</td>
                <td className={`${td} whitespace-nowrap text-right`}><span className="inline-flex gap-1.5">{can("pay") && <button type="button" className={mini} onClick={() => setPay(s)}>Pay</button>}{can("edit") && <button type="button" className={mini} onClick={() => setForm(s)}>Edit</button>}</span></td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      {form && <SupplierForm setup={setup} initial={form} onClose={() => setForm(null)} onSaved={() => { setForm(null); void reload(); }} />}
      {pay && <SupplierPayModal supplier={pay} setup={setup} advance={pay.due <= 0} onClose={() => setPay(null)} onDone={() => { setPay(null); void reload(); }} />}
    </Page>
  );
}
