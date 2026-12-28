import { eq } from "drizzle-orm";
import { db } from "@/db";
import { loginAttempts, users } from "@/db/schema";
import { createSession, digest, jsonError, requestContext, verifyPassword, writeAudit } from "@/lib/security";

export async function POST(request: Request) {
  try {
    const { email, password } = await request.json();
    const normalized = String(email ?? "").trim().toLowerCase();
    const ctx = await requestContext();
    const keyHash = digest(`${ctx.ipHash}:${normalized}`);
    const attempt = (await db.select().from(loginAttempts).where(eq(loginAttempts.keyHash, keyHash)).limit(1))[0];
    if (attempt?.blockedUntil && attempt.blockedUntil > new Date()) {
      await writeAudit("login.rate_limited", false, { metadata: { email: normalized } });
      return Response.json({ error: "Too many attempts. Try again later." }, { status: 429 });
    }
    const user = (await db.select().from(users).where(eq(users.email, normalized)).limit(1))[0];
    const valid = user?.status === "active" && await verifyPassword(String(password ?? ""), user.passwordHash);
    if (!valid) {
      const attempts = (attempt?.attempts ?? 0) + 1;
      await db.insert(loginAttempts).values({
        keyHash, attempts, windowStartedAt: attempt?.windowStartedAt ?? new Date(),
        blockedUntil: attempts >= 5 ? new Date(Date.now() + 15 * 60_000) : null,
      }).onDuplicateKeyUpdate({ set: {
        attempts, blockedUntil: attempts >= 5 ? new Date(Date.now() + 15 * 60_000) : null,
      }});
      await writeAudit("login.failed", false, { actorUserId: user?.id, metadata: { email: normalized } });
      return Response.json({ error: "Invalid email or password." }, { status: 401 });
    }
    await db.delete(loginAttempts).where(eq(loginAttempts.keyHash, keyHash));
    await createSession(user.id);
    await writeAudit("login.succeeded", true, { actorUserId: user.id });
    return Response.json({ ok: true });
  } catch (error) { return jsonError(error); }
}
