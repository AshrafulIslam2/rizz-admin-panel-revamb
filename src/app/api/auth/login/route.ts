import { NextRequest, NextResponse } from "next/server";
import { backendFetch } from "@/lib/backend.server";
import { ROLE_COOKIE, SESSION_COOKIE, createSessionToken, createStaffToken } from "@/lib/session";

const OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
  maxAge: 60 * 60 * 12, // 12 hours
} as const;

function signedIn(token: string, role: string) {
  const res = NextResponse.json({ success: true });
  res.cookies.set(SESSION_COOKIE, token, OPTIONS);
  res.cookies.set(ROLE_COOKIE, role, { ...OPTIONS, httpOnly: false });
  return res;
}

export async function POST(req: NextRequest) {
  const { email, password } = await req.json().catch(() => ({ email: "", password: "" }));

  const validEmail = process.env.ADMIN_EMAIL;
  const validPassword = process.env.ADMIN_PASSWORD;

  if (!validEmail || !validPassword) {
    return NextResponse.json({ error: "Admin credentials are not configured." }, { status: 500 });
  }
  if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
    return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
  }

  if (email === validEmail && password === validPassword) {
    return signedIn(await createSessionToken(email), "owner");
  }

  // Not the owner: maybe a staff login made in Expense Management → Settings.
  try {
    const r = await backendFetch("/expenses/staff/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
      cache: "no-store",
    });
    const staff = await r.json().catch(() => null);
    if (r.status === 429) return NextResponse.json({ error: staff?.message ?? "Too many tries. Wait a few minutes." }, { status: 429 });
    if (r.ok && staff?.ok && staff.id) {
      const rights = Array.isArray(staff.permissions) ? staff.permissions.join(".") : "";
      return signedIn(await createStaffToken({ id: String(staff.id), name: String(staff.name ?? "") }), `staff:${rights}`);
    }
  } catch {
    // Backend not reachable: only the owner login works.
  }
  return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
}
