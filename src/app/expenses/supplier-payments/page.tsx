"use client";

import Link from "next/link";
import { useState } from "react";
import { type Kit, WithSetup } from "@/components/expenses/frame";
import { PaymentModal, PaymentState, SupplierPayModal } from "@/components/expenses/pay";
import { type SupplierLite, SupplierPicker } from "@/components/expenses/pickers";
import { Card, Empty, ErrorBox, Page, Pager, Skeleton, Stat, Table, Tabs, headBtn, headPrimary, mini, small, td, tdn } from "@/components/expenses/ui";
import { type Payment, dayText, query, tk, useDebounced, useLoad } from "@/lib/expenses";

export default function SupplierPaymentsPage() {
  return <WithSetup title="Supplier Payment & Due">{(kit) => <SupplierPayments {...kit} />}</WithSetup>;
}

function SupplierPayments({ setup, can }: Kit) {
  const [tab, setTab] = useState<"due" | "payments">("due");
  const [version, setVersion] = useState(0);
  const dues = useLoad<any>(`/suppliers?sort=due&v=${version}`);
  const [pay, setPay] = useState<null | { supplier: any; advance?: boolean }>(null);
  const [payment, setPayment] = useState<string | null>(null);
  const rows = (dues.data?.rows ?? []).filter((s: any) => s.due > 0 || s.advance > 0);
  const changed = () => { setPay(null); setVersion((v) => v + 1); };
  return (
    <Page wide title="Supplier Payment & Due" sub="Paying an old due lowers what is owed and counts as cash out. It is not a new expense."
      actions={<><Link className={headBtn} href="/expenses/reports?type=supplier_due&preset=all">Due report</Link>{can("pay") && <><button type="button" className={headBtn} onClick={() => setPay({ supplier: null, advance: true })}>Give advance</button><button type="button" className={headPrimary} onClick={() => setPay({ supplier: null })}>+ Pay a supplier</button></>}</>}>
      {dues.data && <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><Stat label="Outstanding due" tone="bad" value={tk(dues.data.totals.due)} sub={`${rows.filter((s: any) => s.due > 0).length} suppliers`} /><Stat label="Advance held by suppliers" value={tk(dues.data.totals.advance)} /><Stat label="Total purchase so far" value={tk(dues.data.totals.purchased)} /><Stat label="Total paid so far" value={tk(dues.data.totals.paid)} /></div>}
      <Tabs value={tab} onChange={setTab} items={[{ key: "due", label: "Who is owed" }, { key: "payments", label: "Payment history" }]} />
      {dues.error && <ErrorBox>{dues.error}</ErrorBox>}
      {tab === "due" && (
        <Card flush>
          {!dues.data ? <div className="p-5"><Skeleton /></div> : (
            <Table heads={["Supplier", "Phone", { label: "Due", right: true }, { label: "Advance held", right: true }, "Last purchase", ""]} empty={rows.length === 0 ? <Empty>Nothing is due to any supplier.</Empty> : undefined}>
              {rows.map((s: any) => (
                <tr key={s.id} className="hover:bg-slate-50/70">
                  <td className={td}><Link href={`/expenses/suppliers/${s.id}`} className="font-semibold text-teal-800 hover:underline">{s.name}</Link>{s.company_name && <span className="block text-xs text-slate-500">{s.company_name}</span>}</td>
                  <td className={`${td} text-xs`}>{s.phone ?? "—"}</td><td className={`${tdn} ${s.due > 0 ? "font-bold text-rose-700" : ""}`}>{tk(s.due)}</td><td className={`${tdn} ${s.advance > 0 ? "font-semibold text-teal-700" : ""}`}>{tk(s.advance)}</td><td className={`${td} text-xs`}>{dayText(s.last_purchase)}</td>
                  <td className={`${td} text-right`}><span className="inline-flex gap-1.5">{can("pay") && s.due > 0 && <button type="button" className={mini} onClick={() => setPay({ supplier: s })}>Pay</button>}<Link className={mini} href={`/expenses/suppliers/${s.id}`}>Ledger</Link></span></td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      )}
      {tab === "payments" && <PaymentList party="supplier" setup={setup} version={version} onOpen={setPayment} />}
      {pay && <SupplierPayModal supplier={pay.supplier} advance={pay.advance} setup={setup} onClose={() => setPay(null)} onDone={changed} />}
      {payment && <PaymentModal id={payment} setup={setup} can={can} onClose={() => setPayment(null)} onChanged={() => setVersion((v) => v + 1)} />}
    </Page>
  );
}

function PaymentList({ setup, party, version, onOpen }: { setup: Kit["setup"]; party: string; version: number; onOpen: (id: string) => void }) {
  const [q, setQ] = useState<Record<string, string>>({ preset: "this_month" });
  const [supplier, setSupplier] = useState<SupplierLite | null>(null);
  const [page, setPage] = useState(1);
  const { data, error } = useLoad<any>(`/payments${query({ ...q, search: useDebounced(q.search ?? ""), supplier_id: supplier?.id, party, page, v: version })}`);
  const set = (p: Record<string, string>) => { setQ((x) => ({ ...x, ...p })); setPage(1); };
  return (
    <Card flush>
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-5 py-4">
        <input className={`${small} min-w-[200px] flex-1`} placeholder="Payment ID, transaction ID, supplier, purchase ID" aria-label="Search" value={q.search ?? ""} onChange={(e) => set({ search: e.target.value })} />
        <div className="w-64"><SupplierPicker setup={setup} value={supplier} canAdd={false} placeholder="Any supplier" onPick={(s) => { setSupplier(s); setPage(1); }} /></div>
        <select className={small} aria-label="Period" value={q.preset} onChange={(e) => set({ preset: e.target.value })}>{[["today", "Today"], ["this_week", "This week"], ["this_month", "This month"], ["last_month", "Last month"], ["last_3_months", "Last 3 months"], ["this_year", "This year"], ["all", "All time"]].map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <select className={small} aria-label="Method" value={q.method ?? ""} onChange={(e) => set({ method: e.target.value })}><option value="">Any method</option>{setup.methods.map((m) => <option key={m.code} value={m.code}>{m.name}</option>)}</select>
        <select className={small} aria-label="Account" value={q.account_id ?? ""} onChange={(e) => set({ account_id: e.target.value })}><option value="">Any account</option>{setup.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
        <select className={small} aria-label="Status" value={q.status ?? ""} onChange={(e) => set({ status: e.target.value })}><option value="">Counted</option><option value="void">Cancelled</option><option value="all">All</option></select>
      </div>
      {error && <div className="p-5"><ErrorBox>{error}</ErrorBox></div>}
      {!data && !error && <div className="p-5"><Skeleton /></div>}
      {data && (
        <>
          <p className="flex flex-wrap gap-x-6 border-b border-slate-100 px-5 py-3 text-sm text-slate-500"><span>Paid <b className="tabular-nums text-slate-900">{tk(data.sums.paid)}</b></span><span>Charges <b className="tabular-nums text-slate-900">{tk(data.sums.charge)}</b></span><span>Total cash out <b className="tabular-nums text-slate-900">{tk(data.sums.outflow)}</b></span></p>
          <Table heads={["Payment", "Date", "Supplier", "For", "Method", { label: "Paid", right: true }, { label: "Charge", right: true }, { label: "Cash out", right: true }, "Reference", "Slip"]} empty={data.rows.length === 0 ? <Empty>No payment in this period.</Empty> : undefined}>
            {data.rows.map((p: Payment) => (
              <tr key={p.id} className={`hover:bg-slate-50/70 ${p.status === "void" ? "text-slate-400 line-through" : ""}`}>
                <td className={`${td} whitespace-nowrap`}><button type="button" onClick={() => onOpen(p.id)} className="font-mono text-xs font-semibold text-teal-800 hover:underline">{p.payment_no}</button> <PaymentState p={p} /></td>
                <td className={`${td} whitespace-nowrap text-xs`}>{dayText(p.date)}</td><td className={td}>{p.party_name}</td><td className={`${td} text-xs`}>{p.title}{p.left ? <span className="block text-teal-700">advance left {tk(p.left)}</span> : null}</td>
                <td className={td}>{p.method_name}{p.account_name && <span className="block text-xs text-slate-500">{p.account_name}</span>}</td><td className={`${tdn} font-semibold`}>{tk(p.amount)}</td><td className={tdn}>{p.charge ? tk(p.charge) : "—"}</td><td className={tdn}>{tk(p.outflow)}</td><td className={`${td} text-xs`}>{p.reference ?? "—"}</td><td className={`${td} text-xs`}>{p.slips ? `${p.slips} file${p.slips === 1 ? "" : "s"}` : "—"}</td>
              </tr>
            ))}
          </Table>
          <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
        </>
      )}
    </Card>
  );
}
