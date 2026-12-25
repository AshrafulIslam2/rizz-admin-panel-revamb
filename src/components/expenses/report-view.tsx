"use client";

import Link from "next/link";
import { useState } from "react";
import { dayText, num, tk } from "@/lib/expenses";
import { mini } from "./ui";

export type Col = { key: string; label: string; type?: "text" | "money" | "qty" | "int" | "date" | "percent"; total?: boolean };
export type RTable = { key: string; title: string; cols: Col[]; rows: Record<string, any>[]; noTotal?: boolean; empty?: string; note?: string };
export type Company = { name: string; tagline: string; address: string; contact: string };
export type Report = {
  type: string; title: string; period: string; from: string | null; to: string | null; basis?: string; filters: string[]; cards: { label: string; value: number; type?: string }[]; tables: RTable[]; notes: string[]; generated_at: string; generated_by: string; company: Company;
};

const right = (c: Col) => ["money", "qty", "int", "percent"].includes(c.type ?? "text");
function show(c: Col, v: any) {
  if (v === null || v === undefined || v === "") return "";
  if (c.type === "money") return typeof v === "number" ? tk(v) : v;
  if (c.type === "qty" || c.type === "int") return typeof v === "number" ? num(v) : v;
  if (c.type === "percent") return typeof v === "number" ? `${v > 0 ? "+" : ""}${v}%` : v;
  if (c.type === "date") return dayText(v);
  return String(v);
}
/** Columns nobody filled in are left out on screen and paper (Excel keeps them all). */
const used = (t: RTable) => t.cols.filter((c) => c.total || t.rows.some((r) => { const v = r[c.key]; return v !== null && v !== undefined && v !== "" && v !== 0; }) || t.rows.length === 0);

const LIMIT = 300;

export function ReportTable({ t, onPay, bare }: { t: RTable; onPay?: (id: string) => void; bare?: boolean }) {
  const [all, setAll] = useState(false);
  const cols = used(t);
  const size = cols.length > 15 ? "print:text-[6.2pt]" : cols.length > 10 ? "print:text-[7pt]" : "print:text-[8pt]";
  const cell = "px-3 py-1.5 align-top print:px-1 print:py-[2px]";
  const total = !t.noTotal && t.rows.length > 0 && cols.some((c) => c.total);
  return (
    <div className="space-y-2">
      {!bare && t.title && <h3 className="text-sm font-bold text-slate-900 print:text-[10pt]">{t.title}</h3>}
      {t.rows.length === 0 ? <p className="rounded-xl bg-slate-50 px-4 py-4 text-sm text-slate-500 print:p-0 print:text-[8pt]">{t.empty ?? "Nothing here."}</p> : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 print:rounded-none print:border-0">
          <table className={`w-full border-collapse text-xs ${size}`}>
            <thead><tr className="bg-slate-900 text-white">{cols.map((c) => <th key={c.key} className={`whitespace-nowrap px-3 py-2 font-semibold print:whitespace-normal print:px-1 print:py-1 ${right(c) ? "text-right" : "text-left"}`}>{c.label}</th>)}</tr></thead>
            <tbody>
              {t.rows.map((r, i) => (
                <tr key={i} className={`border-b border-slate-200 ${r._strong ? "bg-slate-100 font-bold" : ""} ${!all && i >= LIMIT ? "hidden print:table-row" : ""}`}>
                  {cols.map((c, j) => {
                    const text = show(c, r[c.key]);
                    const link = j <= 1 && (c.key === "no" || c.key === "purchase") && text;
                    return (
                      <td key={c.key} className={`${cell} ${right(c) ? "whitespace-nowrap text-right tabular-nums" : c.type === "date" ? "whitespace-nowrap" : "min-w-[60px] max-w-[260px] break-words print:min-w-0"} ${["status", "no", "code", "unit"].includes(c.key) ? "whitespace-nowrap" : ""}`}>
                        {link && r._id ? <Link href={`/expenses/entry/${r._id}`} className="font-mono font-semibold text-teal-800 hover:underline print:text-inherit">{text}</Link>
                          : link && r._pay && onPay ? <button type="button" onClick={() => onPay(r._pay)} className="text-left font-mono font-semibold text-teal-800 hover:underline print:text-inherit">{text}</button> : text}
                      </td>
                    );
                  })}
                </tr>
              ))}
              {total && (
                <tr className="border-y-2 border-slate-900 bg-slate-100 font-bold">
                  {cols.map((c, j) => <td key={c.key} className={`${cell} whitespace-nowrap ${right(c) ? "text-right tabular-nums" : ""}`}>{c.total ? show(c, Math.round((t.rows.reduce((s, r) => s + (typeof r[c.key] === "number" ? r[c.key] : 0), 0) + Number.EPSILON) * 1000) / 1000) : j === cols.findIndex((x) => !x.total) ? "Total" : ""}</td>)}
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      {!all && t.rows.length > LIMIT && <button type="button" className={`${mini} print:hidden`} onClick={() => setAll(true)}>Show all {t.rows.length} rows</button>}
      {t.note && <p className="text-xs text-slate-500 print:text-[7pt]">{t.note}</p>}
    </div>
  );
}

export const Cards = ({ cards }: { cards: { label: string; value: number; type?: string }[] }) => (cards.length ? (
  <div className="flex flex-wrap gap-3 print:gap-2">{cards.map((c) => <div key={c.label} className="min-w-[150px] flex-1 rounded-xl border border-slate-200 px-4 py-2.5 print:rounded print:px-2 print:py-1"><p className="text-[11px] text-slate-500 print:text-[7pt]">{c.label}</p><p className="text-lg font-bold tabular-nums print:text-[10pt]">{c.type === "int" ? num(c.value) : tk(c.value)}</p></div>)}</div>
) : null);
