import { clearSession, jsonError, requireCsrf, writeAudit } from "@/lib/security";

export async function POST() {
  try {
    const auth = await requireCsrf();
    await clearSession();
    await writeAudit("logout", true, { actorUserId: auth.user.id });
    return Response.json({ ok: true });
  } catch (error) { return jsonError(error); }
}
