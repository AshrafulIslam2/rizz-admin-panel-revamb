"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useState } from "react";
import { TransportForm } from "@/components/expenses/entry-forms";
import { WithSetup } from "@/components/expenses/frame";
import { OkBox, Page, Skeleton } from "@/components/expenses/ui";
import { type Entry, tk, useLoad } from "@/lib/expenses";

export default function NewTransportPage({ searchParams }: { searchParams: Promise<{ purchase?: string }> }) {
  const { purchase } = use(searchParams);
  const router = useRouter();
  const [last, setLast] = useState<Entry | null>(null);
  // Opened from a purchase: that purchase is linked from the start.
  const from = useLoad<Entry>(purchase ? `/entries/${purchase}` : null);
  return (
    <WithSetup title="New Transport Expense" need="add">
      {(kit) => (
        <Page title="New Transport Expense" sub="What it cost to bring material to the factory." back={{ href: "/expenses/transport", label: "Transport Expenses" }}>
          {last && <OkBox>Saved {last.expense_no}: {last.name}, {tk(last.total)}. <Link className="font-semibold underline" href={`/expenses/entry/${last.id}`}>Open it</Link></OkBox>}
          {purchase && !from.data && !from.error ? <Skeleton /> : (
            <TransportForm {...kit} canPay={kit.can("pay")} purchase={from.data ?? undefined}
              onSaved={(e, again) => { if (again) { setLast(e); window.scrollTo({ top: 0, behavior: "smooth" }); } else router.push(`/expenses/entry/${e.id}?saved=1`); }} />
          )}
        </Page>
      )}
    </WithSetup>
  );
}
