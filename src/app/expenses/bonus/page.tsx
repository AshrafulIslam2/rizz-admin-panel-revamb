"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { type Kit, WithSetup } from "@/components/expenses/frame";
import { CancelModal, PayEntryModal } from "@/components/expenses/pay";
import { PayRun } from "@/components/expenses/payrun";
import { Card, Empty, ErrorBox, Field, Modal, NumInput, OkBox, Page, SaveNotice, Skeleton, Stat, StatusPill, Table, btn, field, headBtn, headPrimary, mini, primary, small, td, tdn } from "@/components/expenses/ui";
import { BONUS, type EntryRow, api, dayText, query, tk, today, useDebounced, useLoad, useSave } from "@/lib/expenses";

export default function BonusPage() {
  return <WithSetup title="Eid Bonus Management" need="payroll">{(kit) => <Bonus {...kit} />}</WithSetup>;
}

function Bonus({ setup, can }: Kit) {
  const [year, setYear] = useState(today().slice(0, 4));
  const [type, setType] = useState("");
  const { data: d, error, reload } = useLoad<any>(`/payroll/bonus${query({ year, type })}`);
  const [make, setMake] = useState(false);
  const [run, setRun] = useState(false);
  const [pay, setPay] = useState<EntryRow | null>(null);
  const [edit, setEdit] = useState<any>(null);
  const [cancel, setCancel] = useState<EntryRow | null>(null);
  const [ok, setOk] = useState("");
  const open = (d?.rows ?? []).filter((b: any) => b.due > 0);
  const years = Array.from({ length: 6 }, (_, i) => String(Number(today().slice(0, 4)) + 1 - i));
  const done = () => { setPay(null); setEdit(null); setCancel(null); setRun(false); void reload(); };
  return (
    <Page wide title="Eid Bonus Management" sub={`Default ${setup.settings.bonus_percent}% of the monthly salary. Change it in Settings, or per employee while making the list.`}
      actions={<><Link className={headBtn} href="/expenses/reports?type=bonus&preset=this_year">Report</Link>{can("pay") && open.length > 0 && <button type="button" className={headBtn} onClick={() => setRun(true)}>Pay everyone</button>}<button type="button" className={headPrimary} onClick={() => { setOk(""); setMake(true); }}>+ Make bonus list</button></>}>
      <div className="flex flex-wrap gap-2"><select className={small} aria-label="Year" value={year} onChange={(e) => setYear(e.target.value)}>{years.map((y) => <option key={y}>{y}</option>)}</select><select className={small} aria-label="Bonus type" value={type} onChange={(e) => setType(e.target.value)}><option value="">Every bonus</option>{Object.entries(BONUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
      {ok && <OkBox>{ok}</OkBox>}
      {error && <ErrorBox>{error}</ErrorBox>}
      {d && <div className="grid grid-cols-3 gap-3"><Stat label="Total bonus payable" value={tk(d.totals.total)} /><Stat label="Paid" value={tk(d.totals.settled)} /><Stat label="Due" tone={d.totals.due > 0 ? "bad" : "good"} value={tk(d.totals.due)} /></div>}
      <Card flush>
        {!d && !error && <div className="p-5"><Skeleton /></div>}
        {d && (
          <Table heads={["ID", "Employee", "Bonus", { label: "Monthly salary", right: true }, { label: "Rate", right: true }, { label: "Payable", right: true }, { label: "Paid", right: true }, { label: "Due", right: true }, "Paid on", "Status", ""]} empty={d.rows.length === 0 ? <Empty>No bonus for {year} yet.</Empty> : undefined}>
            {d.rows.map((b: any) => (
              <tr key={b.id} className="hover:bg-slate-50/70">
                <td className={td}><Link href={`/expenses/entry/${b.id}`} className="font-mono text-xs font-semibold text-teal-800 hover:underline">{b.expense_no}</Link></td><td className={td}><Link href={`/expenses/employees/${b.employee.id}`} className="font-semibold hover:underline">{b.employee.name}</Link></td><td className={td}>{b.name}</td>
                <td className={tdn}>{tk(b.meta.monthly_salary)}</td><td className={tdn}>{b.meta.percent != null ? `${b.meta.percent}%` : "Fixed"}</td><td className={`${tdn} font-semibold`}>{tk(b.total)}</td><td className={tdn}>{tk(b.settled)}</td><td className={`${tdn} ${b.due > 0 ? "font-semibold text-rose-700" : ""}`}>{tk(b.due)}</td>
                <td className={`${td} text-xs`}>{b.settlements.map((x: any) => dayText(x.payment.date)).join(", ") || "—"}</td><td className={td}><StatusPill e={b} /></td>
                <td className={`${td} whitespace-nowrap text-right`}><span className="inline-flex gap-1.5">{can("pay") && b.due > 0 && <button type="button" className={`${mini} border-teal-300 bg-teal-50 text-teal-800`} onClick={() => setPay(b)}>Pay</button>}{b.settled === 0 && <button type="button" className={mini} onClick={() => setEdit(b)}>Edit</button>}<Link className={mini} href={`/expenses/entry/${b.id}?print=1`}>Slip</Link>{can("approve") && <button type="button" className={mini} onClick={() => setCancel(b)}>Cancel</button>}</span></td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      {make && <MakeList setup={setup} onClose={() => setMake(false)} onDone={(text) => { setMake(false); setOk(text); void reload(); }} />}
      {run && <PayRun title="Pay Eid bonus" setup={setup} rows={open.map((b: any) => ({ id: b.id, name: b.employee.name, sub: b.name, due: b.due, amount: b.due }))} onClose={() => setRun(false)} onSend={async (x) => { await api("/payroll/bonus/pay", "POST", { ...x, rows: x.rows.map(({ id, ...r }) => ({ expense_id: id, ...r })) }); done(); }} />}
      {pay && <PayEntryModal entry={pay} setup={setup} onClose={() => setPay(null)} onDone={done} />}
      {cancel && <CancelModal entry={cancel} onClose={() => setCancel(null)} onDone={done} />}
      {edit && <EditBonus b={edit} onClose={() => setEdit(null)} onDone={done} />}
    </Page>
  );
}

function EditBonus({ b, onClose, onDone }: { b: any; onClose: () => void; onDone: () => void }) {
  const [percent, setPercent] = useState(b.meta.percent != null ? String(b.meta.percent) : "");
  const [fixed, setFixed] = useState(b.meta.fixed != null ? String(b.meta.fixed) : "");
  const save = useSave();
  return (
    <Modal title={`${b.employee.name} — ${b.name}`} sub={`Monthly salary ${tk(b.meta.monthly_salary)}`} onClose={onClose}>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Percentage of salary"><NumInput value={percent} onChange={(v) => { setPercent(v); setFixed(""); }} placeholder="50" /></Field><Field label="Or a fixed amount"><NumInput value={fixed} onChange={(v) => { setFixed(v); setPercent(""); }} placeholder="0" /></Field></div>
      <SaveNotice save={save} />
      <div className="flex justify-end gap-2"><button type="button" className={btn} onClick={onClose}>Cancel</button><button type="button" className={primary} disabled={save.busy || (!percent && !fixed)} onClick={() => save.run(async () => { await api(`/payroll/bonus/${b.id}`, "PATCH", fixed ? { fixed } : { percent }); onDone(); })}>Save</button></div>
    </Modal>
  );
}

function MakeList({ setup, onClose, onDone }: { setup: Kit["setup"]; onClose: () => void; onDone: (text: string) => void }) {
  const [type, setType] = useState("fitr");
  const [label, setLabel] = useState("");
  const [year, setYear] = useState(today().slice(0, 4));
  const [percent, setPercent] = useState(String(setup.settings.bonus_percent));
  const [place, setPlace] = useState("");
  const [date, setDate] = useState(today());
  const p = useDebounced(percent, 300);
  const { data, error } = useLoad<any>(type === "other" && !label.trim() ? null : `/payroll/bonus/preview${query({ type, year, percent: p, location_type: place, label: type === "other" ? label : "", date })}`);
  const [rows, setRows] = useState<Record<string, { on: boolean; amount: string; typed: boolean }>>({});
  const save = useSave();
  useEffect(() => { if (data) setRows((old) => Object.fromEntries(data.rows.map((r: any) => [r.employee.id, { on: !r.existing && (old[r.employee.id]?.on ?? true), typed: old[r.employee.id]?.typed ?? false, amount: old[r.employee.id]?.typed ? old[r.employee.id].amount : String(r.amount) }]))); }, [data]);
  const list = (data?.rows ?? []).filter((r: any) => !r.existing && rows[r.employee.id]?.on && Number(rows[r.employee.id].amount) > 0);
  const total = list.reduce((t: number, r: any) => t + Number(rows[r.employee.id].amount), 0);
  return (
    <Modal title="Make a bonus list" sub="Everyone working now is on it. Take off who does not get it, or type another amount." onClose={onClose} width="max-w-4xl">
      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <Field label="Bonus"><select className={field} value={type} onChange={(e) => setType(e.target.value)}>{Object.entries(BONUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        {type === "other" && <Field label="Name of the bonus" required><input className={field} value={label} placeholder="e.g. Pohela Boishakh" onChange={(e) => setLabel(e.target.value)} /></Field>}
        <Field label="Year"><input className={field} inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, "").slice(0, 4))} /></Field>
        <Field label="% of monthly salary"><NumInput value={percent} onChange={(v) => { setPercent(v); setRows((x) => Object.fromEntries(Object.entries(x).map(([k, r]) => [k, { ...r, typed: false }]))); }} /></Field>
        <Field label="For"><select className={field} value={place} onChange={(e) => setPlace(e.target.value)}><option value="">Everyone</option><option value="factory">Factory</option><option value="showroom">Showroom</option></select></Field>
        <Field label="Date"><input type="date" className={field} value={date} max={today()} onChange={(e) => setDate(e.target.value)} /></Field>
      </div>
      {error && <ErrorBox>{error}</ErrorBox>}
      {data && (
        <Table heads={["", "Employee", "Location", { label: "Monthly salary", right: true }, { label: "Bonus", right: true }]} empty={data.rows.length === 0 ? <Empty>No working employee.</Empty> : undefined}>
          {data.rows.map((r: any) => { const x = rows[r.employee.id]; return (
            <tr key={r.employee.id} className={r.existing || !x?.on ? "opacity-50" : ""}>
              <td className={td}><input type="checkbox" className="h-4 w-4 accent-teal-700" aria-label={r.employee.name} disabled={!!r.existing} checked={!r.existing && !!x?.on} onChange={(e) => setRows({ ...rows, [r.employee.id]: { ...x, on: e.target.checked } })} /></td>
              <td className={td}><b>{r.employee.name}</b><span className="block text-xs text-slate-500">{r.employee.emp_no}{r.employee.joining_date ? ` · joined ${dayText(r.employee.joining_date)}` : ""}</span></td><td className={`${td} text-xs`}>{r.employee.location_name}</td><td className={tdn}>{tk(r.monthly_salary)}</td>
              <td className={tdn}>{r.existing ? <span className="text-xs">Already made: {r.existing.expense_no}, {tk(r.existing.total)}</span> : <NumInput className={`${small} w-28 text-right`} label={`Bonus of ${r.employee.name}`} value={x?.amount ?? ""} onChange={(v) => setRows({ ...rows, [r.employee.id]: { on: true, amount: v, typed: true } })} />}</td>
            </tr>
          ); })}
        </Table>
      )}
      <SaveNotice save={save} />
      <div className="flex items-center justify-end gap-3"><p className="mr-auto text-sm text-slate-600">{list.length} employee{list.length === 1 ? "" : "s"} · <b className="tabular-nums">{tk(total)}</b></p><button type="button" className={btn} onClick={onClose}>Cancel</button>
        <button type="button" className={primary} disabled={save.busy || !list.length || (type === "other" && !label.trim())} onClick={() => save.run(async () => { const x = await api<{ created: number }>("/payroll/bonus", "POST", { type, year, label: type === "other" ? label : null, date, rows: list.map((r: any) => (rows[r.employee.id].typed ? { employee_id: r.employee.id, fixed: rows[r.employee.id].amount } : { employee_id: r.employee.id, percent })) }); onDone(`Bonus made for ${x.created} employee${x.created === 1 ? "" : "s"}. Pay them with “Pay everyone” or one by one.`); })}>{save.busy ? "Saving…" : "Make the list"}</button></div>
    </Modal>
  );
}
