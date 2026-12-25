"use client";

import { useRouter } from "next/navigation";
import { use, useState } from "react";
import Link from "next/link";
import { ExpenseForm } from "@/components/expenses/entry-forms";
import { WithSetup } from "@/components/expenses/frame";
import { OkBox, Page, headBtn } from "@/components/expenses/ui";
import { type Entry, tk } from "@/lib/expenses";

export default function NewExpensePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = use(searchParams);
  const router = useRouter();
  const [last, setLast] = useState<Entry | null>(null);
  return (
    <WithSetup title="Add Expense" need="add">
      {(kit) => (
        <Page title="Add Expense" sub="Bills, rent, snacks, repairs and anything else. Purchases, machines and transport have their own forms."
          actions={<><Link className={headBtn} href="/expenses/purchases/new">Raw material</Link><Link className={headBtn} href="/expenses/machines/new">Machine</Link><Link className={headBtn} href="/expenses/transport/new">Transport</Link></>}>
          {last && <OkBox>Saved {last.expense_no}: {last.name}, {tk(last.total)}. <Link className="font-semibold underline" href={`/expenses/entry/${last.id}`}>Open it</Link></OkBox>}
          <ExpenseForm {...kit} canPay={kit.can("pay")} preset={{ group: q.group, category: q.category, machine: q.machine }}
            onSaved={(e, again) => { if (again) { setLast(e); window.scrollTo({ top: 0, behavior: "smooth" }); } else router.push(`/expenses/entry/${e.id}?saved=1`); }} />
        </Page>
      )}
    </WithSetup>
  );
}
