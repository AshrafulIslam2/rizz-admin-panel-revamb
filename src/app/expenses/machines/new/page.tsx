"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import { MachineForm } from "@/components/expenses/entry-forms";
import { WithSetup } from "@/components/expenses/frame";
import { OkBox, Page } from "@/components/expenses/ui";
import { type Entry, tk } from "@/lib/expenses";

export default function NewEntryPage() {
  const router = useRouter();
  const [last, setLast] = useState<Entry | null>(null);
  return (
    <WithSetup title="New Machine or Asset" need="add">
      {(kit) => (
        <Page title="New Machine or Asset" sub="For a machine you bought. A rented one is added on the machine list." back={{ href: "/expenses/machines", label: "Machine & Asset" }}>
          {last && <OkBox>Saved {last.expense_no}: {last.name}, {tk(last.total)}. <Link className="font-semibold underline" href={`/expenses/entry/${last.id}`}>Open it</Link></OkBox>}
          <MachineForm {...kit} canPay={kit.can("pay")} onSaved={(e, again) => { if (again) { setLast(e); window.scrollTo({ top: 0, behavior: "smooth" }); } else router.push(`/expenses/entry/${e.id}?saved=1`); }} />
        </Page>
      )}
    </WithSetup>
  );
}
