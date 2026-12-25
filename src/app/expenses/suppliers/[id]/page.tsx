"use client";

import Link from "next/link";
import { use, useState } from "react";
import { type Kit, WithSetup } from "@/components/expenses/frame";
import { PaymentModal, PaymentState, SupplierPayModal, UseAdvanceModal } from "@/components/expenses/pay";
import { SupplierForm } from "@/components/expenses/pickers";
import { PrintStyle, SheetFoot, SheetHead, printAs } from "@/components/expenses/print";
import { Card, Empty, ErrorBox, HistoryList, Page, Pill, Skeleton, Stat, StatusPill, Table, Tabs, headBtn, headPrimary, td, tdn } from "@/components/expenses/ui";
import { type EntryRow, type Payment, dayText, tk, useLoad } from "@/lib/expenses";

export default function SupplierPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <WithSetup title="Supplier">{(kit) => <Ledger id={id} {...kit} />}</WithSetup>;
}

function Ledger({ id, setup, can }: Kit & { id: string }) {
  const { data: s, error, reload } = useLoad<any>(`/suppliers/${id}`);
  const [tab, setTab] = useState<"entries" | "payments" | "statement" | "history">("entries");
  const [pay, setPay] = useState<null | "pay" | "advance">(null);
  const [use_, setUse] = useState(false);
  const [edit, setEdit] = useState(false);
  const [payment, setPayment] = useState<string | null>(null);
  const back = { href: "/expenses/suppliers", label: "Supplier Management" };
  if (error) return <Page title="Supplier" back={back}><ErrorBox>{error}</ErrorBox></Page>;
  if (!s) return <Page title="Supplier" back={back}><Skeleton rows={7} /></Page>;
  const entries = s.entries as EntryRow[]; const payments = s.payments as Payment[];
  const done = () => { setPay(null); setUse(false); setEdit(false); void reload(); };
  return (
    <>
      <PrintStyle />
      <Page title={<span className="flex items-center gap-3">{s.name}{!s.active && <Pill>Inactive</Pill>}</span>} sub={[s.company_name, s.phone, s.address].filter(Boolean).join(" · ")} back={back}
        actions={<>
          {can("pay") && <button type="button" className={headPrimary} onClick={() => setPay("pay")}>Pay supplier</button>}
          {can("pay") && <button type="button" className={headBtn} onClick={() => setPay("advance")}>Give advance</button>}
          {can("pay") && s.totals.advance > 0 && s.totals.due > 0 && <button type="button" className={headBtn} onClick={() => setUse(true)}>Use advance</button>}
          <button type="button" className={headBtn} onClick={() => printAs(`RIZZ-ledger-${s.name}`)}>Print ledger</button>
          {can("edit") && <button type="button" className={headBtn} onClick={() => setEdit(true)}>Edit</button>}
        </>}>
        <div className="space-y-5 print:hidden">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Stat label="Total purchase" value={tk(s.totals.purchased)} /><Stat label="Opening due" value={tk(s.totals.opening_due)} sub="From before this system" /><Stat label="Total paid" value={tk(s.totals.paid)} sub={s.totals.charges ? `Charges ${tk(s.totals.charges)} extra, not part of it` : undefined} />
            <Stat label="Outstanding due" tone={s.totals.due > 0 ? "bad" : "good"} value={tk(s.totals.due)} /><Stat label="Advance paid" tone={s.totals.advance > 0 ? "good" : "plain"} value={tk(s.totals.advance)} sub="Not used on a purchase yet" />
          </div>
          {s.purchase_orders > 0 && <p className="text-sm text-slate-600">This supplier also has {s.purchase_orders} finished-goods purchase order{s.purchase_orders === 1 ? "" : "s"}. <Link href="/purchases" className="font-semibold text-teal-700 hover:underline">Open Purchase Orders</Link></p>}
          <Tabs value={tab} onChange={setTab} items={[{ key: "entries", label: `Purchases and bills (${entries.length})` }, { key: "payments", label: `Payments (${payments.length})` }, { key: "statement", label: "Ledger with balance" }, { key: "history", label: "Changes" }]} />
          <Card flush={tab !== "history"}>
            {tab === "entries" && (
              <Table heads={["ID", "Date", "What", "Bill no.", { label: "Total", right: true }, { label: "Paid", right: true }, { label: "Due", right: true }, "Status"]} empty={entries.length === 0 ? <Empty>No purchase from this supplier yet.</Empty> : undefined}>
                {entries.map((e) => <tr key={e.id} className={e.status === "void" ? "text-slate-400 line-through" : ""}><td className={td}><Link className="font-mono text-xs font-semibold text-teal-800 hover:underline" href={`/expenses/entry/${e.id}`}>{e.expense_no}</Link></td><td className={`${td} whitespace-nowrap text-xs`}>{dayText(e.date)}</td><td className={td}>{e.name}</td><td className={`${td} text-xs`}>{e.bill_no ?? "—"}</td><td className={tdn}>{tk(e.total)}</td><td className={tdn}>{tk(e.settled)}</td><td className={`${tdn} ${e.due > 0 ? "font-semibold text-rose-700" : ""}`}>{tk(e.due)}</td><td className={td}><StatusPill e={e} /></td></tr>)}
              </Table>
            )}
            {tab === "payments" && (
              <Table heads={["Payment", "Date", "For", "Method", { label: "Paid", right: true }, { label: "Charge", right: true }, { label: "Advance left", right: true }, "Reference"]} empty={payments.length === 0 ? <Empty>No payment yet.</Empty> : undefined}>
                {payments.map((p) => <tr key={p.id} className={p.status === "void" ? "text-slate-400 line-through" : ""}><td className={td}><button type="button" className="font-mono text-xs font-semibold text-teal-800 hover:underline" onClick={() => setPayment(p.id)}>{p.payment_no}</button> <PaymentState p={p} /></td><td className={`${td} whitespace-nowrap text-xs`}>{dayText(p.date)}</td><td className={`${td} text-xs`}>{p.title}</td><td className={td}>{p.method_name}{p.account_name && <span className="block text-xs text-slate-500">{p.account_name}</span>}</td><td className={`${tdn} font-semibold`}>{tk(p.amount)}</td><td className={tdn}>{p.charge ? tk(p.charge) : "—"}</td><td className={`${tdn} text-teal-700`}>{p.left ? tk(p.left) : "—"}</td><td className={`${td} text-xs`}>{p.reference ?? "—"}</td></tr>)}
              </Table>
            )}
            {tab === "statement" && <Statement s={s} />}
            {tab === "history" && <HistoryList rows={s.history} />}
          </Card>
        </div>
        <div className="sheet hidden text-[11px] print:block">
          <SheetHead title="Supplier Ledger" company={setup.company} lines={[<b key="n">{s.name}</b>, s.company_name, s.phone, `As of ${dayText(setup.today)}`]} />
          <div className="mt-3 grid grid-cols-4 gap-3">{([["Total purchase", s.totals.purchased], ["Total paid", s.totals.paid], ["Outstanding due", s.totals.due], ["Advance held", s.totals.advance]] as [string, number][]).map(([k, v]) => <p key={k} className="rounded border border-slate-300 px-2 py-1"><span className="block text-[9px] text-slate-500">{k}</span><b>{tk(v)}</b></p>)}</div>
          <div className="mt-3"><Statement s={s} paper /></div>
          <SheetFoot by={setup.me.name} at={new Date().toISOString()} />
        </div>
      </Page>
      {pay && <SupplierPayModal supplier={s} setup={setup} advance={pay === "advance"} onClose={() => setPay(null)} onDone={done} />}
      {use_ && <UseAdvanceModal supplier={s} entries={entries} advance={s.totals.advance} onClose={() => setUse(false)} onDone={done} />}
      {edit && <SupplierForm setup={setup} initial={s} onClose={() => setEdit(false)} onSaved={done} />}
      {payment && <PaymentModal id={payment} setup={setup} can={can} onClose={() => setPayment(null)} onChanged={reload} />}
    </>
  );
}

function Statement({ s, paper }: { s: any; paper?: boolean }) {
  const a = paper ? "border-b border-slate-200 py-1 pr-2" : td; const b = paper ? "border-b border-slate-200 py-1 pl-2 text-right tabular-nums" : tdn;
  const body = s.statement.map((r: any, i: number) => <tr key={i}><td className={`${a} whitespace-nowrap`}>{dayText(r.date)}</td><td className={`${a} font-mono text-xs`}>{r.no}</td><td className={a}>{r.type === "opening" ? "Opening due" : r.type === "payment" ? `Paid by ${r.text}` : r.text}{r.bill_no ? ` (${r.bill_no})` : ""}</td><td className={b}>{r.debit ? tk(r.debit) : ""}</td><td className={b}>{r.credit ? tk(r.credit) : ""}</td><td className={`${b} font-semibold`}>{tk(r.balance)}</td></tr>);
  const heads = ["Date", "ID", "Details", { label: "Purchase", right: true }, { label: "Payment", right: true }, { label: "Balance", right: true }];
  if (paper) return <table className="w-full border-collapse"><thead><tr className="border-y border-slate-900 text-[9px]">{heads.map((h, i) => <th key={i} className={`py-1 ${typeof h === "string" ? "text-left" : "text-right"}`}>{typeof h === "string" ? h : h.label}</th>)}</tr></thead><tbody>{body}</tbody></table>;
  return <Table heads={heads} empty={s.statement.length === 0 ? <Empty>No activity yet.</Empty> : undefined}>{body}</Table>;
}
