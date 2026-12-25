"use client";

import Link from "next/link";
import { use, useEffect, useRef, useState } from "react";
import { type Kit, WithSetup } from "@/components/expenses/frame";
import { CancelModal, PayEntryModal, PaymentModal } from "@/components/expenses/pay";
import { SlipGallery } from "@/components/expenses/pickers";
import { PrintStyle, SheetFoot, SheetHead, Signatures, printAs } from "@/components/expenses/print";
import { Card, ErrorBox, HistoryList, OkBox, Page, PlaceTag, SaveNotice, Skeleton, StatusPill, Table, Thumb, headBtn, headPrimary, mini, td, tdn } from "@/components/expenses/ui";
import { ATTR, type Entry, api, dayText, monthText, num, sizeText, timeText, tk, useLoad, useSave, variantText } from "@/lib/expenses";

const LIST: Record<string, { href: string; label: string }> = {
  expense: { href: "/expenses/all", label: "All Expenses" }, purchase: { href: "/expenses/purchases", label: "Raw Material Purchase" }, machine: { href: "/expenses/machines", label: "Machine & Asset" },
  transport: { href: "/expenses/transport", label: "Transport Expenses" }, salary: { href: "/expenses/salary", label: "Salary Management" }, bonus: { href: "/expenses/bonus", label: "Eid Bonus" }, opening: { href: "/expenses/all", label: "All Expenses" },
};

export default function EntryPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ print?: string; saved?: string }> }) {
  const { id } = use(params);
  const { print, saved } = use(searchParams);
  return <WithSetup title="Expense">{(kit) => <Detail id={id} kit={kit} print={!!print} saved={!!saved} />}</WithSetup>;
}

function Detail({ id, kit, print, saved }: { id: string; kit: Kit; print: boolean; saved: boolean }) {
  const { setup, can } = kit;
  const { data: e, error, reload } = useLoad<Entry>(`/entries/${id}`);
  const [pay, setPay] = useState(false);
  const [cancel, setCancel] = useState(false);
  const [payment, setPayment] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ id: string; reason: string } | null>(null);
  const save = useSave();
  const printed = useRef(false);
  useEffect(() => {
    if (!e || !print || printed.current) return;
    printed.current = true;
    const t = setTimeout(() => printAs(`RIZZ-${e.expense_no}`), 600);
    return () => clearTimeout(t);
  }, [e, print]);

  if (error) return <Page title="Expense" back={{ href: "/expenses/all", label: "All Expenses" }}><ErrorBox>{error}</ErrorBox></Page>;
  if (!e) return <Page title="Expense"><Skeleton rows={8} /></Page>;
  const live = e.status === "active";
  const editable = live && ["expense", "purchase", "machine", "transport"].includes(e.kind) && can("edit") && (e.approval === "pending" || can("approve"));
  const m = e.meta ?? {};
  const facts: [string, React.ReactNode][] = [
    ["Date", dayText(e.date)], ...(e.month ? [["For the month", monthText(e.month)] as [string, string]] : []),
    ["Category", [e.category_name, e.kind === "expense" ? e.subcategory_name : null].filter(Boolean).join(" › ")],
    ["Location", <PlaceTag key="p" type={e.location_type} name={e.location_name} />],
    [e.employee_id ? "Employee" : "Supplier / payee", e.supplier_id ? <Link key="s" className="text-teal-800 hover:underline" href={`/expenses/suppliers/${e.supplier_id}`}>{e.party_name}</Link> : e.employee_id ? <Link key="e" className="text-teal-800 hover:underline" href={`/expenses/employees/${e.employee_id}`}>{e.party_name}</Link> : e.party_name ?? "—"],
    ...(e.bill_no ? [[e.kind === "transport" ? "Receipt no." : "Bill / invoice no.", e.bill_no] as [string, string]] : []),
    ...(e.machine && e.kind !== "machine" ? [["Machine", <Link key="m" className="text-teal-800 hover:underline" href={`/expenses/machines/${e.machine.id}`}>{e.machine.name} ({e.machine.code})</Link>] as [string, React.ReactNode]] : []),
    ...(m.rent_from || m.rent_to ? [["Rent period", `${dayText(m.rent_from)} – ${dayText(m.rent_to)}`] as [string, string]] : []),
    ...(e.kind === "machine" ? ([["Code", <Link key="mc" className="text-teal-800 hover:underline" href={`/expenses/machines/${e.machine_id}`}>{m.machine_code}</Link>], ["Brand / model", [e.machine?.brand, e.machine?.model].filter(Boolean).join(" ") || "—"], ["Serial", e.machine?.serial ?? "—"], ["Warranty", [e.machine?.warranty, e.machine?.warranty_until && `until ${dayText(e.machine.warranty_until)}`].filter(Boolean).join(", ") || "—"]] as [string, React.ReactNode][]) : []),
    ...(e.kind === "transport" ? ([["Route", [m.origin, m.destination].filter(Boolean).join(" → ") || "—"], ["Packages", m.packages ?? "—"], ["Material supplier", m.goods_supplier ?? "—"], ["Material", m.material_description ?? "—"]] as [string, React.ReactNode][]) : []),
    ...(e.kind === "bonus" ? ([["Bonus year", m.year], ["Worked out from", m.percent != null ? `${m.percent}% of ${tk(m.monthly_salary)}` : `Fixed amount (salary ${tk(m.monthly_salary)})`]] as [string, React.ReactNode][]) : []),
    ...(e.description ? [["Description", e.description] as [string, string]] : []), ...(e.note ? [["Note", e.note] as [string, string]] : []),
    ["Entered by", `${e.created_by}, ${timeText(e.created_at)}`], ...(e.updated_by ? [["Last change", `${e.updated_by}, ${timeText(e.updated_at)}`] as [string, string]] : []), ...(e.approved_by && e.approved_by !== e.created_by ? [["Approved by", e.approved_by] as [string, string]] : []),
  ];

  return (
    <>
      <PrintStyle />
      <Page title={<span className="flex flex-wrap items-center gap-3">{e.name}<StatusPill e={e} /></span>} sub={<span className="font-mono">{e.expense_no}</span>} back={LIST[e.kind]}
        actions={<>
          {e.approval === "pending" && live && can("approve") && <button type="button" className={headPrimary} disabled={save.busy} onClick={() => save.run(async () => { await api("/entries/approve", "POST", { ids: [e.id] }); await reload(); })}>Approve</button>}
          {live && e.approval === "approved" && e.due > 0 && can("pay") && <button type="button" className={headPrimary} onClick={() => setPay(true)}>Record payment</button>}
          {editable && <Link href={`/expenses/entry/${e.id}/edit`} className={headBtn}>Edit</Link>}
          {e.kind === "purchase" && live && can("add") && <Link href={`/expenses/transport/new?purchase=${e.id}`} className={headBtn}>+ Transport</Link>}
          <button type="button" className={headBtn} onClick={() => printAs(`RIZZ-${e.expense_no}`)}>Print / PDF</button>
          {live && e.kind !== "salary" && (can("approve") || (e.approval === "pending" && can("edit"))) && <button type="button" className={headBtn} onClick={() => setCancel(true)}>Cancel entry</button>}
        </>}>
        <div className="space-y-5 print:hidden">
          {saved && live && <OkBox>Saved as {e.expense_no}.{e.approval === "pending" ? " It waits for approval and is in no total until then." : ""}</OkBox>}
          {!live && <div className="rounded-xl bg-slate-200/70 px-4 py-3 text-sm text-slate-700"><b>Cancelled</b> by {e.voided_by}, {timeText(e.voided_at)}: {e.void_reason}</div>}
          <SaveNotice save={save} />
          <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
            <div className="min-w-0 space-y-5">
              <Card title="Details">
                <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">{facts.map(([k, v]) => <div key={k}><dt className="text-xs text-slate-500">{k}</dt><dd className="font-medium text-slate-900">{v}</dd></div>)}</dl>
              </Card>
              {e.kind === "salary" && <SalaryWork e={e} />}
              {e.lines.length > 0 && (
                <Card title={`Items (${e.lines.length})`} flush>
                  <Table heads={["", "Material", "Color / thickness / size", { label: "Quantity", right: true }, { label: "Unit price", right: true }, { label: "Total", right: true }]}>
                    {e.lines.map((l, i) => (
                      <tr key={l.id ?? i}>
                        <td className={td}><Thumb src={l.image} size={44} /></td>
                        <td className={td}>{l.material_id ? <Link href={`/expenses/materials/${l.material_id}`} className="font-semibold hover:underline">{l.name}</Link> : <b>{l.name}</b>} <span className="font-mono text-xs text-slate-500">{l.code}</span>{l.type_name && <span className="block text-xs text-slate-500">{l.type_name}{Object.entries(l.attributes ?? {}).map(([k, v]) => ` · ${ATTR[k] ?? k}: ${v}`).join("")}</span>}</td>
                        <td className={`${td} text-xs`}>{variantText(l) || "—"}{l.size_qty && <span className="block text-slate-500">{sizeText(l.size_qty)}</span>}</td>
                        <td className={tdn}>{num(l.qty)} {l.unit}{l.base_unit !== l.unit && <span className="block text-xs text-slate-500">{num(l.base_qty)} {l.base_unit.toLowerCase()}</span>}</td>
                        <td className={tdn}>{tk(l.unit_price)}</td>
                        <td className={`${tdn} font-semibold`}>{tk(l.total)}</td>
                      </tr>
                    ))}
                  </Table>
                </Card>
              )}
              {e.kind === "transport" && (
                <Card title="Cost">
                  <dl className="space-y-1.5 text-sm">{([["Intercity transport (stage 1)", m.intercity], ["Local transport (stage 2)", m.local], ["Loading / unloading", m.loading], ["Additional charge", m.additional]] as [string, number][]).map(([k, v]) => <div key={k} className="flex justify-between"><dt className="text-slate-600">{k}</dt><dd className="font-semibold tabular-nums">{tk(v)}</dd></div>)}</dl>
                  {e.purchases.length > 0 && <div className="mt-4 border-t border-slate-100 pt-3 text-sm"><p className="mb-1.5 text-xs font-semibold text-slate-600">Purchases carried</p>{e.purchases.map((p) => <Link key={p.id} href={`/expenses/entry/${p.id}`} className={`flex justify-between py-1 hover:underline ${p.status === "void" ? "line-through" : ""}`}><span><b className="font-mono text-xs">{p.expense_no}</b> {p.name} · {p.party_name}</span><span className="tabular-nums">{tk(p.total)}</span></Link>)}</div>}
                </Card>
              )}
              <Card title="Payments" flush className="scroll-mt-20">
                <div id="payments">
                  {e.payments.length === 0 ? <p className="px-5 py-5 text-sm text-slate-500">Nothing paid yet.</p> : (
                    <Table heads={["Payment", "Date", "Method", { label: "On this entry", right: true }, { label: "Charge", right: true }, "Reference", ""]}>
                      {e.payments.map((p) => (
                        <tr key={p.id} className={p.voided_at ? "text-slate-400 line-through" : ""}>
                          <td className={td}><button type="button" className="font-mono text-xs font-semibold text-teal-800 hover:underline" onClick={() => setPayment(p.payment.id)}>{p.payment.payment_no}</button></td>
                          <td className={`${td} whitespace-nowrap text-xs`}>{dayText(p.date)}</td>
                          <td className={td}>{p.kind === "advance" ? <>From advance<span className="block text-xs text-slate-500">no cash moved</span></> : <>{p.payment.method_name}{p.payment.account_name && <span className="block text-xs text-slate-500">{p.payment.account_name}</span>}</>}</td>
                          <td className={`${tdn} font-semibold`}>{tk(p.amount)}</td>
                          <td className={tdn}>{p.kind === "payment" && p.payment.charge ? tk(p.payment.charge) : "—"}</td>
                          <td className={`${td} text-xs`}>{p.payment.week_no ? `Week ${p.payment.week_no}` : ""} {p.payment.reference ?? ""}</td>
                          <td className={`${td} text-right`}>{!p.voided_at && p.kind === "advance" && can("pay") && <button type="button" className={mini} onClick={() => setUndo({ id: p.id, reason: "" })}>Take back</button>}</td>
                        </tr>
                      ))}
                    </Table>
                  )}
                  {undo && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-amber-50 px-5 py-3 text-sm">
                      <input autoFocus className="min-w-[220px] flex-1 rounded-lg border border-slate-200 px-3 py-1.5" placeholder="Why take this adjustment back?" aria-label="Reason" value={undo.reason} onChange={(ev) => setUndo({ ...undo, reason: ev.target.value })} />
                      <button type="button" className={mini} disabled={!undo.reason.trim() || save.busy} onClick={() => save.run(async () => { await api(`/payments/adjustments/${undo.id}/undo`, "POST", { reason: undo.reason }); setUndo(null); await reload(); })}>Take back</button><button type="button" className={mini} onClick={() => setUndo(null)}>Leave it</button>
                    </div>
                  )}
                </div>
              </Card>
              <Card title="Change history"><HistoryList rows={e.history} /></Card>
            </div>
            <aside className="space-y-5">
              <Card title="Amounts">
                <dl className="space-y-2 text-sm">
                  {(e.discount > 0 || e.extra_charges > 0) && <Row k={e.kind === "machine" ? "Machine price" : "Subtotal"} v={tk(e.subtotal)} />}
                  {e.discount > 0 && <Row k="Discount" v={`− ${tk(e.discount)}`} />}
                  {e.extra_charges > 0 && <Row k={e.kind === "machine" ? "Installation and transport" : m.extra_note ?? "Additional charges"} v={`+ ${tk(e.extra_charges)}`} />}
                  <Row k="Total" v={tk(e.total)} strong />
                  <Row k="Paid" v={tk(e.settled)} />
                  {live && <div className={`flex justify-between rounded-lg px-3 py-2 font-bold ${e.due > 0 ? "bg-rose-50 text-rose-800" : "bg-emerald-50 text-emerald-800"}`}><dt>{e.due > 0 ? "Remaining due" : "Fully paid"}</dt><dd className="tabular-nums">{e.due > 0 ? tk(e.due) : "✓"}</dd></div>}
                </dl>
                {e.landed && e.landed.transport > 0 && <div className="mt-4 border-t border-slate-100 pt-3 text-sm"><Row k="Transport share" v={`+ ${tk(e.landed.transport)}`} /><Row k="Landed cost" v={tk(e.landed.total)} strong /><p className="mt-1 text-[11px] text-slate-500">From {e.landed.from.map((f) => f.expense_no).join(", ")}. For information: transport is already its own expense.</p></div>}
              </Card>
              <Card title="Slips"><SlipGallery files={e.attachments} entity="expense" entityId={e.id} canEdit={live && (can("edit") || can("add"))} onChange={reload} /></Card>
            </aside>
          </div>
        </div>
        <Voucher e={e} by={setup.me.name} company={setup.company} />
      </Page>
      {pay && <PayEntryModal entry={e} setup={setup} onClose={() => setPay(false)} onDone={() => { setPay(false); void reload(); }} />}
      {cancel && <CancelModal entry={e} onClose={() => setCancel(false)} onDone={() => { setCancel(false); void reload(); }} />}
      {payment && <PaymentModal id={payment} setup={setup} can={can} onClose={() => setPayment(null)} onChanged={reload} />}
    </>
  );
}

const Row = ({ k, v, strong }: { k: string; v: React.ReactNode; strong?: boolean }) => <div className={`flex justify-between gap-3 ${strong ? "font-bold text-slate-900" : ""}`}><dt className={strong ? "" : "text-slate-600"}>{k}</dt><dd className="tabular-nums">{v}</dd></div>;

function SalaryWork({ e }: { e: Entry }) {
  const m = e.meta ?? {};
  return (
    <Card title="How the salary was worked out" right={<Link href={`/expenses/salary?month=${e.month}`} className="text-xs font-semibold text-teal-700 hover:underline">Open the salary sheet</Link>}>
      <dl className="space-y-1.5 text-sm">
        {(m.parts ?? []).map((p: any, i: number) => <Row key={i} k={p.days === m.month_days ? `Basic, full month at ${tk(p.monthly_salary)}` : `Basic, ${p.days} of ${m.month_days} days at ${tk(p.monthly_salary)} (${dayText(p.from)} – ${dayText(p.to)})`} v={tk(p.amount)} />)}
        <Row k={`Overtime${m.ot_hours ? ` (${num(m.ot_hours)} hours)` : ""}`} v={tk(m.overtime)} /><Row k="Allowance" v={tk(m.allowance)} /><Row k="Bonus" v={tk(m.bonus)} /><Row k={`Other deduction${m.adjust_note ? ` (${m.adjust_note})` : ""}`} v={`− ${tk(m.deduction)}`} />
        <div className="border-t border-slate-200 pt-1.5"><Row k="Total payable" v={tk(e.total)} strong /></div>
      </dl>
    </Card>
  );
}

/** What comes out on paper. */
function Voucher({ e, by, company }: { e: Entry; by: string; company: Kit["setup"]["company"] }) {
  const m = e.meta ?? {};
  const title = e.kind === "salary" ? "Salary Slip" : e.kind === "purchase" ? "Purchase Voucher" : e.kind === "bonus" ? "Bonus Slip" : e.kind === "transport" ? "Transport Voucher" : e.kind === "machine" ? "Asset Purchase Voucher" : "Expense Voucher";
  const live = e.payments.filter((p) => !p.voided_at);
  const cell = "border-b border-slate-200 py-1 pr-2 align-top";
  return (
    <div className="sheet hidden text-[11px] text-slate-800 print:block">
      <SheetHead title={title} company={company} lines={[<b key="n" className="font-mono text-[11px]">{e.expense_no}</b>, `Date: ${dayText(e.date)}`, e.month ? `Month: ${monthText(e.month)}` : null, e.location_name, e.status === "void" ? <b key="v">CANCELLED — {e.void_reason}</b> : null]} />
      <table className="mt-4 w-full"><tbody>
        <tr><td className="w-1/2 align-top"><p className="text-[9px] text-slate-500">{e.employee_id ? "Employee" : "Paid to"}</p><p className="text-[13px] font-bold">{e.party_name ?? "—"}</p>{e.employee && <p>{e.employee.emp_no}{e.employee.designation ? ` · ${e.employee.designation}` : ""}</p>}{e.supplier && <p>{[e.supplier.company_name, e.supplier.phone, e.supplier.address].filter(Boolean).join(" · ")}</p>}</td>
          <td className="align-top"><p className="text-[9px] text-slate-500">For</p><p className="font-semibold">{e.name}</p><p>{[e.category_name, e.kind === "expense" ? e.subcategory_name : null].filter(Boolean).join(" › ")}{e.bill_no ? ` · Bill ${e.bill_no}` : ""}</p>{[e.description, e.note].filter(Boolean).map((t) => <p key={t}>{t}</p>)}</td></tr>
      </tbody></table>
      {e.lines.length > 0 && (
        <table className="mt-4 w-full border-collapse"><thead><tr className="border-y border-slate-900 text-left text-[9px]"><th className="py-1 pr-2">#</th><th className="py-1 pr-2">Item</th><th className="py-1 pr-2">Code</th><th className="py-1 pr-2">Color / thickness</th><th className="py-1 pr-2 text-right">Quantity</th><th className="py-1 pr-2 text-right">Unit price</th><th className="py-1 text-right">Total</th></tr></thead>
          <tbody>{e.lines.map((l, i) => <tr key={i}><td className={cell}>{i + 1}</td><td className={`${cell} font-semibold`}>{l.name}</td><td className={cell}>{l.code}</td><td className={cell}>{[variantText(l), sizeText(l.size_qty)].filter(Boolean).join(" · ")}</td><td className={`${cell} text-right`}>{num(l.qty)} {l.unit}</td><td className={`${cell} text-right`}>{tk(l.unit_price)}</td><td className="border-b border-slate-200 py-1 text-right font-semibold">{tk(l.total)}</td></tr>)}</tbody></table>
      )}
      <div className="keep mt-4 grid grid-cols-2 gap-8">
        <div>
          {live.length > 0 && <><p className="mb-1 text-[9px] font-semibold text-slate-500">Payments</p>{live.map((p) => <p key={p.id}>{dayText(p.date)} · {p.kind === "advance" ? "Adjusted from advance" : `${p.payment.method_name}${p.payment.reference ? ` (${p.payment.reference})` : ""}${p.payment.week_no ? `, week ${p.payment.week_no}` : ""}`} · <b>{tk(p.amount)}</b>{p.kind === "payment" && p.payment.charge ? ` + charge ${tk(p.payment.charge)}` : ""}</p>)}</>}
        </div>
        <dl className="space-y-0.5">
          {e.kind === "salary" && <><Row k={`Basic (${m.days}/${m.month_days} days)`} v={tk(m.basic)} />{m.overtime > 0 && <Row k={`Overtime (${num(m.ot_hours)} h)`} v={tk(m.overtime)} />}{m.allowance > 0 && <Row k="Allowance" v={tk(m.allowance)} />}{m.bonus > 0 && <Row k="Bonus" v={tk(m.bonus)} />}{m.deduction > 0 && <Row k="Deduction" v={`− ${tk(m.deduction)}`} />}</>}
          {e.kind === "transport" && <><Row k="Intercity transport" v={tk(m.intercity)} /><Row k="Local transport" v={tk(m.local)} />{m.loading > 0 && <Row k="Loading / unloading" v={tk(m.loading)} />}{m.additional > 0 && <Row k="Additional" v={tk(m.additional)} />}</>}
          {e.kind === "machine" && <><Row k={`Price (${m.quantity} × ${tk(m.purchase_price)})`} v={tk(e.subtotal)} />{m.installation_cost > 0 && <Row k="Installation" v={tk(m.installation_cost)} />}{m.transport_cost > 0 && <Row k="Transport" v={tk(m.transport_cost)} />}</>}
          {e.kind !== "machine" && e.discount > 0 && <Row k="Discount" v={`− ${tk(e.discount)}`} />}
          {e.kind !== "machine" && e.extra_charges > 0 && <Row k={m.extra_note ?? "Additional charges"} v={tk(e.extra_charges)} />}
          <div className="border-t border-slate-900 pt-1 text-[13px]"><Row k={e.kind === "salary" ? "Total payable" : "Total"} v={tk(e.total)} strong /></div>
          <Row k="Paid" v={tk(e.settled)} /><Row k="Remaining due" v={tk(e.due)} strong />
        </dl>
      </div>
      <Signatures names={[e.employee_id ? "Received by employee" : "Received by", "Prepared by", "Authorized by — RIZZ Leather"]} />
      <SheetFoot by={by} at={new Date().toISOString()} />
    </div>
  );
}
