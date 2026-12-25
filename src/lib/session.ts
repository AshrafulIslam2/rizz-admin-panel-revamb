import { SignJWT, jwtVerify } from "jose";

const SESSION_COOKIE = "admin_session";
const SESSION_DURATION = "12h";
/** Read by the menu only, to show a staff login its own pages. It gives no rights. */
const ROLE_COOKIE = "admin_role";

/** The owner signs in with ADMIN_EMAIL; staff logins (Expense Management → Settings) open only that area. */
export type Session = { role: "owner"; email: string } | { role: "staff"; id: string; name: string };

function getSecretKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is not set.");
  return new TextEncoder().encode(secret);
}

const sign = (payload: Record<string, string>) =>
  new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(SESSION_DURATION)
    .sign(getSecretKey());

export async function createSessionToken(email: string): Promise<string> {
  return sign({ email });
}

export async function createStaffToken(staff: { id: string; name: string }): Promise<string> {
  return sign({ role: "staff", staff_id: staff.id, name: staff.name });
}

export async function readSession(token: string | undefined): Promise<Session | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (payload.role === "staff") {
      return typeof payload.staff_id === "string" && payload.staff_id ? { role: "staff", id: payload.staff_id, name: String(payload.name ?? "") } : null;
    }
    return { role: "owner", email: String(payload.email ?? "") };
  } catch {
    return null;
  }
}

export async function verifySessionToken(token: string): Promise<boolean> {
  return (await readSession(token)) !== null;
}

/** What a staff login may open, pages and API alike. The backend checks its rights again. */
export function staffMay(pathname: string): boolean {
  return /^\/expenses(\/|$)/.test(pathname) || /^\/api\/backend\/(expenses|uploads)(\/|$)/.test(pathname) || pathname.startsWith("/api/auth/");
}

export { ROLE_COOKIE, SESSION_COOKIE };
