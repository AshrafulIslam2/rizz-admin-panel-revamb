"use client";

import Link from "next/link";
import { useState } from "react";
import { thisMonth, tk, useLoad } from "@/lib/expenses";
import { EntryList } from "./entry-list";
import { WithSetup } from "./frame";
import { Card, Page, Skeleton, Stat, headBtn, headPrimary, small } from "./ui";

const BASES = { factory: { location_type: "factory", kind: "expense,salary,bonus" }, showroom: { location_type: "showroom", kind: "expense,salary,bonus" } };

/** Factory Expenses and Showroom Expenses: totals per category for a month, then the entries. */
export function PlacePage({ type }: { type: "factory" | "showroom" }) {
  const title = type === "factory" ? "Factory Expenses" : "Showroom Expenses";
  const [month, setMonth] = useState(thisMonth());
  const [branch, setBranch] = useState("");
  const { data } = useLoad<any>(`/reports/${type}?preset=custom&from=${month}-01&to=${month}-${String(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate())}${branch ? `&location_id=${branch}` : ""}`);
  return (
    <WithSetup title={title}>
      {({ setup, can }) => {
        const branches = setup.locations.filter((l) => l.type === type && l.active);
        const have = new Map<string, any>((data?.tables?.[0]?.rows ?? []).map((r: any) => [r.name, r]));
        const cats = [...setup.categories.filter((c) => c.group === type && c.active).map((c) => c.name), ...[...have.keys()].filter((n) => !setup.categories.some((c) => c.group === type && c.active && c.name === n))];
        return (
          <Page wide title={title} sub={type === "factory" ? "Water, electricity, rent, repairs and the other running costs of the factory." : "Running costs of the showroom. Its salaries come from Salary Management, so they are never entered twice."}
            actions={<><Link className={headBtn} href={`/expenses/reports?type=${type}`}>Report / Excel</Link>{can("add") && <Link className={headPrimary} href={`/expenses/new?group=${type}`}>+ Add expense</Link>}</>}>
            <Card title="Month by category" right={
              <div className="flex flex-wrap gap-2">
                {branches.length > 1 && <select className={small} aria-label="Branch" value={branch} onChange={(e) => setBranch(e.target.value)}><option value="">All {type === "factory" ? "factories" : "showrooms"}</option>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>}
                <input type="month" aria-label="Month" className={small} value={month} max={thisMonth()} onChange={(e) => e.target.value && setMonth(e.target.value)} />
              </div>}>
              {!data ? <Skeleton rows={2} /> : (
                <>
                  <div className="mb-4 grid grid-cols-3 gap-3">{data.cards.map((c: any) => <Stat key={c.label} label={c.label} value={tk(c.value)} tone={c.label === "Due" && c.value > 0 ? "bad" : "plain"} />)}</div>
                  <div className="grid gap-x-8 sm:grid-cols-2 xl:grid-cols-3">
                    {cats.map((name) => {
                      const r = have.get(name); const c = setup.categories.find((x) => x.group === type && x.name === name);
                      return (
                        <div key={name} className="flex items-center justify-between gap-3 border-b border-slate-100 py-2 text-sm">
                          <span className={r ? "text-slate-800" : "text-slate-400"}>{name}{r?.count > 1 ? <span className="text-xs text-slate-500"> × {r.count}</span> : null}</span>
                          <span className="flex items-center gap-2 whitespace-nowrap">
                            {r ? <><b className="tabular-nums">{tk(r.total)}</b>{r.due > 0 && <span className="text-xs text-rose-700">due {tk(r.due)}</span>}</> : c && can("add") ? <Link href={`/expenses/new?category=${c.id}`} className="text-xs font-semibold text-teal-700 hover:underline">+ Enter</Link> : <span className="text-xs text-slate-400">—</span>}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </Card>
            <EntryList setup={setup} can={can} base={BASES[type]} show={{ category: type }} />
          </Page>
        );
      }}
    </WithSetup>
  );
}
