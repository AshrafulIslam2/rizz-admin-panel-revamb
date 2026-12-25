"use client";

import { useRef, useState } from "react";
import { type Setup, api, monthText, photoUrl, thisMonth, tk, today, uploadSlips, useSave } from "@/lib/expenses";
import { Check, Field, Group, Modal, NumInput, SaveNotice, Thumb, btn, field, mini, primary } from "./ui";

/** New employee, or changes to an old one. The salary itself changes through a revision, so its history is kept. */
export function EmployeeForm({ setup, initial, onClose, onSaved }: { setup: Setup; initial?: any; onClose: () => void; onSaved: (e: any) => void }) {
  const [f, setF] = useState({
    name: initial?.name ?? "", phone: initial?.phone ?? "", address: initial?.address ?? "", designation: initial?.designation ?? "", department: initial?.department ?? "", note: initial?.note ?? "",
    location_id: initial?.location_id ?? setup.locations.find((l) => l.type === "factory")?.id ?? "", joining_date: initial?.joining_date ?? "", payroll_start: initial?.payroll_start ?? thisMonth(),
    monthly_salary: initial ? "" : "", salary_type: initial?.salary_type ?? "weekly", weekly_amount: initial?.weekly_amount ? String(initial.weekly_amount) : "", ot_eligible: initial?.ot_eligible ?? true, ot_rate: initial?.ot_rate ? String(initial.ot_rate) : "",
    opening_due: initial?.opening_due ? String(initial.opening_due) : "", opening_advance: initial?.opening_advance ? String(initial.opening_advance) : "", photo_id: initial?.photo_id ?? (null as string | null),
  });
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const save = useSave();
  const set = (k: string, v: any) => setF((x) => ({ ...x, [k]: v }));
  const rules = setup.settings;
  const hourly = Number(f.monthly_salary || initial?.monthly_salary || 0) / (rules.ot_days * rules.ot_hours);
  async function photo(list: FileList | null) {
    if (!list?.length) return;
    setBusy(true);
    try { const [p] = await uploadSlips([list[0]], { kind: "photo" }); set("photo_id", p.id); } catch (e: any) { save.setError(e.message); } finally { setBusy(false); }
  }
  const submit = () => save.run(async (ok) => {
    const body: any = { ...f, joining_date: f.joining_date || null, weekly_amount: f.weekly_amount || 0, ot_rate: f.ot_rate || null, opening_due: f.opening_due || 0, opening_advance: f.opening_advance || 0, confirm_duplicate: ok };
    if (initial) delete body.monthly_salary;
    onSaved(initial ? await api(`/payroll/employees/${initial.id}`, "PATCH", body) : await api("/payroll/employees", "POST", body));
  });
  return (
    <Modal title={initial ? `Edit ${initial.name}` : "New employee"} onClose={onClose} width="max-w-3xl">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Group label="Photo" className="lg:row-span-2">
          <div className="flex items-center gap-3"><Thumb src={photoUrl(f.photo_id)} size={72} /><input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { void photo(e.target.files); e.target.value = ""; }} /><button type="button" className={mini} disabled={busy} onClick={() => file.current?.click()}>{busy ? "Uploading…" : f.photo_id ? "Change" : "Add photo"}</button></div>
        </Group>
        <Field label="Name" required><input className={field} autoFocus value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
        <Field label="Phone"><input className={field} inputMode="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
        <Field label="Work location" required><select className={field} value={f.location_id} onChange={(e) => set("location_id", e.target.value)}>{setup.locations.filter((l) => l.active || l.id === f.location_id).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></Field>
        <Field label="Joining date" hint="Someone who joins mid-month is paid by day."><input type="date" className={field} value={f.joining_date} onChange={(e) => set("joining_date", e.target.value)} /></Field>
        <Field label="Designation"><input className={field} list="exp-designations" value={f.designation} onChange={(e) => set("designation", e.target.value)} /></Field>
        <Field label="Department"><input className={field} list="exp-departments" value={f.department} onChange={(e) => set("department", e.target.value)} /></Field>
        <Field label="Address"><input className={field} value={f.address} onChange={(e) => set("address", e.target.value)} /></Field>
        <datalist id="exp-designations">{(setup.lists.designation ?? []).filter((o) => o.active).map((o) => <option key={o.id} value={o.value} />)}</datalist>
        <datalist id="exp-departments">{(setup.lists.department ?? []).filter((o) => o.active).map((o) => <option key={o.id} value={o.value} />)}</datalist>
      </div>
      <div className="grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-3">
        {!initial ? <Field label="Monthly salary" required><NumInput value={f.monthly_salary} onChange={(v) => set("monthly_salary", v)} placeholder="0" /></Field>
          : <div><p className="mb-1 text-xs font-semibold text-slate-600">Monthly salary</p><p className="py-2 text-sm font-semibold">{tk(initial.monthly_salary)} <span className="font-normal text-slate-500">— change it with “Change salary”</span></p></div>}
        <Field label="Paid"><select className={field} value={f.salary_type} onChange={(e) => set("salary_type", e.target.value)}><option value="weekly">Part every week, rest at month end</option><option value="monthly">Once a month</option></select></Field>
        {f.salary_type === "weekly" && <Field label="Weekly amount" hint="Part of the monthly salary, not extra."><NumInput value={f.weekly_amount} onChange={(v) => set("weekly_amount", v)} placeholder="e.g. 3000" /></Field>}
        <Field label="Salary counted from" hint={`From ${monthText(f.payroll_start)}. Months before it go in the opening due.`}><input type="month" className={field} value={f.payroll_start} onChange={(e) => e.target.value && set("payroll_start", e.target.value)} /></Field>
        <div className="space-y-2 pt-6"><Check checked={f.ot_eligible} onChange={(v) => set("ot_eligible", v)}>Gets overtime</Check></div>
        {f.ot_eligible && <Field label="Own overtime rate per hour" hint={`Empty = salary ÷ ${rules.ot_days} days ÷ ${rules.ot_hours} hours${hourly ? ` = ${tk(hourly)}` : ""}`}><NumInput value={f.ot_rate} onChange={(v) => set("ot_rate", v)} placeholder={hourly ? hourly.toFixed(2) : ""} /></Field>}
        <Field label="Opening salary due" hint="Unpaid salary from before this system."><NumInput value={f.opening_due} onChange={(v) => set("opening_due", v)} placeholder="0" /></Field>
        <Field label="Opening advance" hint="Advance they already hold."><NumInput value={f.opening_advance} onChange={(v) => set("opening_advance", v)} placeholder="0" /></Field>
        <Field label="Note"><input className={field} value={f.note} onChange={(e) => set("note", e.target.value)} /></Field>
      </div>
      <SaveNotice save={save} />
      <div className="flex justify-end gap-2"><button type="button" className={btn} onClick={onClose}>Cancel</button><button type="button" className={primary} disabled={save.busy || busy || !f.name.trim() || (!initial && f.monthly_salary === "")} onClick={submit}>{save.busy ? "Saving…" : "Save employee"}</button></div>
    </Modal>
  );
}

export function SalaryForm({ employee, onClose, onSaved }: { employee: any; onClose: () => void; onSaved: (e: any) => void }) {
  const [salary, setSalary] = useState("");
  const [weekly, setWeekly] = useState(employee.weekly_amount ? String(employee.weekly_amount) : "");
  const [from, setFrom] = useState(`${thisMonth()}-01`);
  const [note, setNote] = useState("");
  const save = useSave();
  return (
    <Modal title={`Change salary — ${employee.name}`} sub={`Now ${tk(employee.monthly_salary)} a month`} onClose={onClose}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="New monthly salary" required><NumInput autoFocus value={salary} onChange={setSalary} placeholder={String(employee.monthly_salary)} /></Field>
        <Field label="From" required hint="Earlier days keep the old salary. Mid-month is counted by day."><input type="date" className={field} value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        {employee.salary_type === "weekly" && <Field label="Weekly amount"><NumInput value={weekly} onChange={setWeekly} /></Field>}
        <Field label="Reason"><input className={field} value={note} placeholder="e.g. yearly raise" onChange={(e) => setNote(e.target.value)} /></Field>
      </div>
      <SaveNotice save={save} />
      <div className="flex justify-end gap-2"><button type="button" className={btn} onClick={onClose}>Cancel</button><button type="button" className={primary} disabled={save.busy || !salary || !from} onClick={() => save.run(async () => { onSaved(await api(`/payroll/employees/${employee.id}/salary`, "POST", { monthly_salary: salary, effective_from: from, note, ...(employee.salary_type === "weekly" ? { weekly_amount: weekly || 0 } : {}) })); })}>Save new salary</button></div>
    </Modal>
  );
}

export function LeaveForm({ employee, onClose, onSaved }: { employee: any; onClose: () => void; onSaved: (e: any) => void }) {
  const [day, setDay] = useState(today());
  const [reason, setReason] = useState("");
  const save = useSave();
  return (
    <Modal title={`${employee.name} is leaving`} sub="The last month is counted up to the last working day. Dues and advances stay on the profile." onClose={onClose}>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Last working day" required><input type="date" className={field} value={day} onChange={(e) => setDay(e.target.value)} /></Field><Field label="Reason"><input className={field} value={reason} onChange={(e) => setReason(e.target.value)} /></Field></div>
      <SaveNotice save={save} />
      <div className="flex justify-end gap-2"><button type="button" className={btn} onClick={onClose}>Cancel</button><button type="button" className={primary} disabled={save.busy || !day} onClick={() => save.run(async () => { onSaved(await api(`/payroll/employees/${employee.id}/status`, "POST", { status: "inactive", resigned_on: day, reason })); })}>Save</button></div>
    </Modal>
  );
}
