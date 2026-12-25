"use client";

import Link from "next/link";
import { use } from "react";
import { EntryList } from "@/components/expenses/entry-list";
import { WithSetup } from "@/components/expenses/frame";
import { Page, headBtn, headPrimary } from "@/components/expenses/ui";

const BASE = {};

export default function AllExpensesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = use(searchParams);
  const initial = Object.fromEntries(Object.entries(q).filter(([, v]) => v)) as Record<string, string>;
  return (
    <WithSetup title="All Expenses">
      {(kit) => (
        <Page wide title="All Expenses" sub="Bills, purchases, machines, transport, salaries and bonuses in one list. Charges on payments are in the Transaction Charge report."
          actions={<><Link className={headBtn} href="/expenses/reports?type=detailed">Report / Excel</Link>{kit.can("add") && <Link className={headPrimary} href="/expenses/new">+ Add expense</Link>}</>}>
          <EntryList setup={kit.setup} can={kit.can} base={BASE} initial={initial} show={{ kind: true, place: true }} />
        </Page>
      )}
    </WithSetup>
  );
}
