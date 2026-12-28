import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, permissions, sessions, users } from "@/db/schema";

function scrypt(password: string, salt: Buffer, length: number, options: { N: number; r: number; p: number }) {
  return new Promise<Buffer>((resolve, reject) => {
    scryptCallback(password, salt, length, options, (error, derivedKey) => error ? reject(error) : resolve(derivedKey));
  });
}
export const SESSION_COOKIE = "__Host-intranet_session";
const SESSION_DAYS = Number(process.env.SESSION_DAYS ?? 1);

export function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export async function hashPassword(password: string) {
  if (password.length < 14 || password.length > 256) throw new Error("Password must be 14–256 characters");
  const salt = randomBytes(16);
  const derived = await scrypt(password.normalize("NFKC"), salt, 64, { N: 32768, r: 8, p: 1 });
  return `scrypt$32768$8$1$${salt.toString("base64")}$${derived.toString("base64")}`;
}

export async function verifyPassword(password: string, encoded: string) {
  try {
    const [name, n, r, p, salt64, hash64] = encoded.split("$");
    if (name !== "scrypt") return false;
    const expected = Buffer.from(hash64, "base64");
    const actual = await scrypt(password.normalize("NFKC"), Buffer.from(salt64, "base64"), expected.length, {
      N: Number(n), r: Number(r), p: Number(p),
    });
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export async function requestContext() {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  return {
    ipHash: digest(`${process.env.AUDIT_IP_PEPPER ?? "dev-only"}:${ip}`),
    userAgent: (h.get("user-agent") ?? "unknown").slice(0, 500),
  };
}

export async function writeAudit(eventType: string, success: boolean, details: {
  actorUserId?: string | null; targetType?: string; targetId?: string; metadata?: Record<string, unknown>;
} = {}) {
  const ctx = await requestContext();
  await db.insert(auditLogs).values({ ...ctx, eventType, success, ...details });
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const csrf = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400000);
  const ctx = await requestContext();
  await db.insert(sessions).values({
    userId, tokenHash: digest(token), csrfHash: digest(csrf), expiresAt, ...ctx,
  });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, { httpOnly: true, secure: true, sameSite: "strict", path: "/", expires: expiresAt });
  jar.set("intranet_csrf", csrf, { httpOnly: false, secure: true, sameSite: "strict", path: "/", expires: expiresAt });
}

export async function getSession() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const rows = await db.select({ session: sessions, user: users }).from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, digest(token)), isNull(sessions.revokedAt), gt(sessions.expiresAt, new Date()), eq(users.status, "active")))
    .limit(1);
  return rows[0] ?? null;
}

export async function requireSession() {
  const session = await getSession();
  if (!session) throw new Response("Authentication required", { status: 401 });
  return session;
}

export async function requirePermission(pageId: string, level: "view" | "edit" | "admin") {
  const auth = await requireSession();
  const rows = await db.select().from(permissions).where(and(eq(permissions.roleId, auth.user.roleId), eq(permissions.pageId, pageId))).limit(1);
  const grant = rows[0];
  const allowed = level === "view" ? grant?.canView : level === "edit" ? grant?.canEdit : grant?.canAdmin;
  if (!allowed) {
    await writeAudit("access.denied", false, { actorUserId: auth.user.id, targetType: "page", targetId: pageId, metadata: { level } });
    throw new Response("Forbidden", { status: 403 });
  }
  return auth;
}

export async function requireCsrf() {
  const auth = await requireSession();
  const supplied = (await headers()).get("x-csrf-token") ?? "";
  if (!supplied || digest(supplied) !== auth.session.csrfHash) throw new Response("Invalid CSRF token", { status: 403 });
  return auth;
}

export async function clearSession() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (token) await db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.tokenHash, digest(token)));
  (await cookies()).delete(SESSION_COOKIE);
  (await cookies()).delete("intranet_csrf");
}

export function jsonError(error: unknown) {
  if (error instanceof Response) return error;
  console.error(error);
  return Response.json({ error: "Request failed" }, { status: 500 });
}
