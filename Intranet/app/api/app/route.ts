import { randomUUID } from "node:crypto";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, contentBlocks, pages, permissions, roles, users } from "@/db/schema";
import { hashPassword, jsonError, requireCsrf, requirePermission, requireSession, writeAudit } from "@/lib/security";

export async function GET(request: Request) {
  try {
    const auth = await requireSession();
    const url = new URL(request.url);
    const page = (await db.select().from(pages).where(eq(pages.slug, url.searchParams.get("page") ?? "home")).limit(1))[0];
    if (!page) return new Response("Not found", { status: 404 });
    await requirePermission(page.id, "view");
    const grant = (await db.select().from(permissions).where(and(eq(permissions.pageId, page.id), eq(permissions.roleId, auth.user.roleId))).limit(1))[0];
    const blocks = await db.select().from(contentBlocks).where(eq(contentBlocks.pageId, page.id)).orderBy(asc(contentBlocks.position));
    const payload: Record<string, unknown> = {
      user: { id: auth.user.id, email: auth.user.email, displayName: auth.user.displayName },
      page, blocks, capabilities: { edit: grant.canEdit, admin: grant.canAdmin },
    };
    if (grant.canAdmin) {
      payload.users = await db.select({ id: users.id, email: users.email, displayName: users.displayName, status: users.status, roleId: users.roleId, roleName: roles.name })
        .from(users).innerJoin(roles, eq(users.roleId, roles.id)).orderBy(asc(users.displayName));
      payload.roles = await db.select().from(roles).orderBy(asc(roles.name));
      payload.pages = await db.select().from(pages).orderBy(asc(pages.title));
      payload.permissions = await db.select().from(permissions);
      payload.audit = await db.select().from(auditLogs).orderBy(desc(auditLogs.occurredAt)).limit(100);
    }
    return Response.json(payload);
  } catch (error) { return jsonError(error); }
}

export async function POST(request: Request) {
  try {
    const auth = await requireCsrf();
    const input = await request.json();
    const page = (await db.select().from(pages).where(eq(pages.slug, input.pageSlug ?? "home")).limit(1))[0];
    if (!page) return new Response("Not found", { status: 404 });
    const action = String(input.action ?? "");
    if (action.startsWith("content.")) {
      await requirePermission(page.id, "edit");
      if (action === "content.create") {
        const createdId = randomUUID();
        await db.insert(contentBlocks).values({
          id: createdId,
          pageId: page.id, type: input.type, title: input.title, body: input.body || null, url: input.url || null,
          position: Number(input.position ?? 0), createdBy: auth.user.id, updatedBy: auth.user.id,
        });
        await writeAudit("content.created", true, { actorUserId: auth.user.id, targetType: "content", targetId: createdId });
      } else if (action === "content.update") {
        await db.update(contentBlocks).set({ type: input.type, title: input.title, body: input.body || null, url: input.url || null, updatedBy: auth.user.id, updatedAt: new Date() })
          .where(and(eq(contentBlocks.id, input.id), eq(contentBlocks.pageId, page.id)));
        await writeAudit("content.updated", true, { actorUserId: auth.user.id, targetType: "content", targetId: input.id });
      } else if (action === "content.delete") {
        await db.delete(contentBlocks).where(and(eq(contentBlocks.id, input.id), eq(contentBlocks.pageId, page.id)));
        await writeAudit("content.deleted", true, { actorUserId: auth.user.id, targetType: "content", targetId: input.id });
      } else if (action === "content.reorder") {
        const ids = Array.isArray(input.ids) ? input.ids.slice(0, 100) : [];
        await Promise.all(ids.map((id: string, position: number) => db.update(contentBlocks).set({ position, updatedBy: auth.user.id, updatedAt: new Date() }).where(and(eq(contentBlocks.id, id), eq(contentBlocks.pageId, page.id)))));
        await writeAudit("content.reordered", true, { actorUserId: auth.user.id, targetType: "page", targetId: page.id });
      }
    } else {
      await requirePermission(page.id, "admin");
      if (action === "user.create") {
        const createdId = randomUUID();
        await db.insert(users).values({
          id: createdId,
          email: String(input.email).trim().toLowerCase(), displayName: input.displayName, roleId: input.roleId, passwordHash: await hashPassword(input.password),
        });
        await writeAudit("user.created", true, { actorUserId: auth.user.id, targetType: "user", targetId: createdId });
      } else if (action === "user.status") {
        if (input.id === auth.user.id && input.status === "disabled") return Response.json({ error: "You cannot disable your own account." }, { status: 400 });
        await db.update(users).set({ status: input.status, updatedAt: new Date() }).where(eq(users.id, input.id));
        await writeAudit("user.status_changed", true, { actorUserId: auth.user.id, targetType: "user", targetId: input.id, metadata: { status: input.status } });
      } else if (action === "user.password") {
        await db.update(users).set({ passwordHash: await hashPassword(input.password), passwordChangedAt: new Date(), updatedAt: new Date() }).where(eq(users.id, input.id));
        await writeAudit("user.password_reset", true, { actorUserId: auth.user.id, targetType: "user", targetId: input.id });
      } else if (action === "user.role") {
        await db.update(users).set({ roleId: input.roleId, updatedAt: new Date() }).where(eq(users.id, input.id));
        await writeAudit("user.role_changed", true, { actorUserId: auth.user.id, targetType: "user", targetId: input.id, metadata: { roleId: input.roleId } });
      } else if (action === "permission.set") {
        await db.insert(permissions).values({
          roleId: input.roleId, pageId: input.pageId, canView: !!input.canView, canEdit: !!input.canEdit, canAdmin: !!input.canAdmin,
        }).onDuplicateKeyUpdate({ set: {
          canView: !!input.canView, canEdit: !!input.canEdit, canAdmin: !!input.canAdmin,
        }});
        await writeAudit("permission.changed", true, { actorUserId: auth.user.id, targetType: "role", targetId: input.roleId, metadata: { pageId: input.pageId } });
      }
    }
    return Response.json({ ok: true });
  } catch (error) { return jsonError(error); }
}
