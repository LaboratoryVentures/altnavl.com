import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { pages, permissions, roles, users } from "@/db/schema";
import { hashPassword, jsonError, writeAudit } from "@/lib/security";

export async function POST(request: Request) {
  try {
    const supplied = request.headers.get("authorization");
    if (!process.env.BOOTSTRAP_TOKEN || supplied !== `Bearer ${process.env.BOOTSTRAP_TOKEN}`) return new Response("Not found", { status: 404 });
    const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(users);
    if (Number(count) > 0) return Response.json({ error: "Bootstrap is already complete." }, { status: 409 });
    const { email, displayName, password } = await request.json();
    const adminRoleId = randomUUID();
    const memberRoleId = randomUUID();
    const homeId = randomUUID();
    const adminId = randomUUID();
    await db.insert(roles).values([
      { id: adminRoleId, name: "Administrator", description: "Full intranet administration", isSystem: true },
      { id: memberRoleId, name: "Member", description: "Standard intranet access", isSystem: true },
    ]);
    await db.insert(pages).values({ id: homeId, slug: "home", title: "Home", description: "Intranet dashboard" });
    await db.insert(users).values({
      id: adminId, email: String(email).trim().toLowerCase(), displayName: String(displayName), passwordHash: await hashPassword(String(password)), roleId: adminRoleId,
    });
    await db.insert(permissions).values([
      { roleId: adminRoleId, pageId: homeId, canView: true, canEdit: true, canAdmin: true },
      { roleId: memberRoleId, pageId: homeId, canView: true, canEdit: false, canAdmin: false },
    ]);
    await writeAudit("system.bootstrapped", true, { actorUserId: adminId });
    return Response.json({ ok: true }, { status: 201 });
  } catch (error) { return jsonError(error); }
}
