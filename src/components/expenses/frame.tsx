"use client";

import { type ReactNode } from "react";
import { type Permission, type Setup, useSetup } from "@/lib/expenses";
import { ErrorBox, Page, Skeleton } from "./ui";

export type Kit = { setup: Setup; reload: () => Promise<unknown>; can: (p: Permission) => boolean };

/** Every expense page waits here for the lists and the rights of the login. */
export function WithSetup({ title, need, children }: { title: string; need?: Permission; children: (kit: Kit) => ReactNode }) {
  const { setup, error, reload, can } = useSetup();
  if (error && !setup) return <Page title={title}><ErrorBox>{error}</ErrorBox></Page>;
  if (!setup) return <Page title={title}><Skeleton rows={7} /></Page>;
  if (need && !can(need)) return <Page title={title}><ErrorBox>Your login may not open this page. The owner can change that in Expense Management → Settings → Staff logins.</ErrorBox></Page>;
  return <>{children({ setup, reload, can })}</>;
}
