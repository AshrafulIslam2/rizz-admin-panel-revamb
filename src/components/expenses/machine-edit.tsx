"use client";

import { useState } from "react";
import { type Setup, api, useSave } from "@/lib/expenses";
import { PictureInput } from "./pickers";
import { Field, Group, Modal, NumInput, SaveNotice, btn, field, primary } from "./ui";

/** A rented machine, an old one bought before this system, or the details of any machine. */
export function MachineEdit({ setup, initial, rented, onClose, onSaved }: { setup: Setup; initial?: any; rented: boolean; onClose: () => void; onSaved: (m: any) => void }) {
  const [f, setF] = useState({
    name: initial?.name ?? "", code: "", brand: initial?.brand ?? "", model: initial?.model ?? "", serial: initial?.serial ?? "", owner_name: initial?.owner_name ?? "", location_id: initial?.location_id ?? setup.locations.find((l) => l.type === "factory")?.id ?? "",
    rent_start: initial?.rent_start ?? "", rent_end: initial?.rent_end ?? "", rent_amount: initial?.rent_amount ? String(initial.rent_amount) : "", warranty: initial?.warranty ?? "", warranty_until: initial?.warranty_until ?? "", note: initial?.note ?? "", status: initial?.status ?? "active", quantity: String(initial?.quantity ?? 1),
  });
  const [image, setImage] = useState<string | null>(initial?.image ?? null);
  const save = useSave();
  const set = (k: string, v: string) => setF((x) => ({ ...x, [k]: v }));
  const submit = () => save.run(async () => {
    const body: any = { ...f, image, rent_start: f.rent_start || null, rent_end: f.rent_end || null, rent_amount: f.rent_amount || null, warranty_until: f.warranty_until || null, ownership: rented ? "rented" : "owned" };
    if (initial) { delete body.code; delete body.ownership; delete body.quantity; } else delete body.status;
    onSaved(initial ? await api(`/machines/${initial.id}`, "PATCH", body) : await api("/machines", "POST", body));
  });
  return (
    <Modal title={initial ? `Edit ${initial.name}` : rented ? "Add a rented machine" : "Add a machine you already own"} sub={initial ? "What it cost is changed on its purchase entry." : rented ? "Rent itself is entered as an expense each time." : "Bought before this system. It goes on the asset list; no expense is made."} onClose={onClose} width="max-w-2xl">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Machine name" required><input className={field} autoFocus value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
        <Group label="Picture"><PictureInput value={image} onChange={setImage} size={48} /></Group>
        {!initial && <Field label="Machine code" hint="Empty = next AST code"><input className={`${field} font-mono uppercase`} value={f.code} onChange={(e) => set("code", e.target.value)} /></Field>}
        <Field label="Location" required><select className={field} value={f.location_id} onChange={(e) => set("location_id", e.target.value)}>{setup.locations.filter((l) => l.active || l.id === f.location_id).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></Field>
        <Field label="Brand"><input className={field} value={f.brand} onChange={(e) => set("brand", e.target.value)} /></Field>
        <Field label="Model"><input className={field} value={f.model} onChange={(e) => set("model", e.target.value)} /></Field>
        <Field label="Serial number"><input className={field} value={f.serial} onChange={(e) => set("serial", e.target.value)} /></Field>
        {!rented && !initial && <Field label="Quantity"><NumInput value={f.quantity} onChange={(v) => set("quantity", v.replace(/\D/g, ""))} /></Field>}
        {rented && <><Field label="Owner / supplier" required><input className={field} value={f.owner_name} onChange={(e) => set("owner_name", e.target.value)} /></Field><Field label="Usual rent"><NumInput value={f.rent_amount} onChange={(v) => set("rent_amount", v)} placeholder="0" /></Field><Field label="Rent from"><input type="date" className={field} value={f.rent_start} onChange={(e) => set("rent_start", e.target.value)} /></Field><Field label="Rent to"><input type="date" className={field} value={f.rent_end} onChange={(e) => set("rent_end", e.target.value)} /></Field></>}
        {!rented && <><Field label="Warranty"><input className={field} value={f.warranty} onChange={(e) => set("warranty", e.target.value)} /></Field><Field label="Warranty until"><input type="date" className={field} value={f.warranty_until} onChange={(e) => set("warranty_until", e.target.value)} /></Field></>}
        {initial && <Field label="Status"><select className={field} value={f.status} onChange={(e) => set("status", e.target.value)}><option value="active">In use</option><option value="inactive">Not in use</option>{rented ? <option value="returned">Returned to the owner</option> : <option value="sold">Sold</option>}</select></Field>}
        <Field label="Note" className="sm:col-span-2"><input className={field} value={f.note} onChange={(e) => set("note", e.target.value)} /></Field>
      </div>
      <SaveNotice save={save} />
      <div className="flex justify-end gap-2"><button type="button" className={btn} onClick={onClose}>Cancel</button><button type="button" className={primary} disabled={save.busy || !f.name.trim() || (rented && !f.owner_name.trim())} onClick={submit}>{save.busy ? "Saving…" : "Save"}</button></div>
    </Modal>
  );
}
export const MACHINE_STATUS: Record<string, string> = { active: "In use", inactive: "Not in use", sold: "Sold", returned: "Returned", void: "Purchase cancelled" };
