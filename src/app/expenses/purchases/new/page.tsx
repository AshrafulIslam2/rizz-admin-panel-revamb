"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import { PurchaseForm } from "@/components/expenses/entry-forms";
import { WithSetup } from "@/components/expenses/frame";
import { OkBox, Page } from "@/components/expenses/ui";
import { type Entry, tk } from "@/lib/expenses";

export default function NewEntryPage() {
  const router = useRouter();
  const [last, setLast] = useState<Entry | null>(null);
  return (
    <WithSetup title="New Raw Material Purchase" need="add">
      {(kit) => (
        <Page title="New Raw Material Purchase" sub="One supplier, one bill, as many materials as needed." back={{ href: "/expenses/purchases", label: "Raw Material Purchase" }}>
          {last && <OkBox>Saved {last.expense_no}: {last.name}, {tk(last.total)}. <Link className="font-semibold underline" href={`/expenses/entry/${last.id}`}>Open it</Link></OkBox>}
          <PurchaseForm {...kit} canPay={kit.can("pay")} onSaved={(e, again) => { if (again) { setLast(e); window.scrollTo({ top: 0, behavior: "smooth" }); } else router.push(`/expenses/entry/${e.id}?saved=1`); }} />
        </Page>
      )}
    </WithSetup>
  );
}
