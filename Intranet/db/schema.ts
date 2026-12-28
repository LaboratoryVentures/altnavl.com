import { randomUUID } from "node:crypto";
import { boolean, index, int, json, mysqlEnum, mysqlTable, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/mysql-core";

const id = (name: string) => varchar(name, { length: 36 }).$defaultFn(() => randomUUID());

export const roles = mysqlTable("roles", {
  id: id("id").primaryKey(), name: varchar("name", { length: 191 }).notNull(), description: text("description"), isSystem: boolean("is_system").default(false).notNull(),
}, (t) => [uniqueIndex("roles_name_uq").on(t.name)]);

export const users = mysqlTable("users", {
  id: id("id").primaryKey(), email: varchar("email", { length: 320 }).notNull(), displayName: varchar("display_name", { length: 191 }).notNull(), passwordHash: text("password_hash").notNull(),
  status: mysqlEnum("status", ["active", "disabled"]).default("active").notNull(), roleId: varchar("role_id", { length: 36 }).references(() => roles.id).notNull(),
  mfaRequired: boolean("mfa_required").default(false).notNull(), mfaSecretEncrypted: text("mfa_secret_encrypted"), passwordChangedAt: timestamp("password_changed_at").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(), updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => [uniqueIndex("users_email_uq").on(t.email), index("users_role_idx").on(t.roleId)]);

export const pages = mysqlTable("pages", {
  id: id("id").primaryKey(), slug: varchar("slug", { length: 191 }).notNull(), title: varchar("title", { length: 191 }).notNull(), description: text("description"),
  isPublished: boolean("is_published").default(true).notNull(), createdAt: timestamp("created_at").defaultNow().notNull(), updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => [uniqueIndex("pages_slug_uq").on(t.slug)]);

export const permissions = mysqlTable("permissions", {
  id: id("id").primaryKey(), roleId: varchar("role_id", { length: 36 }).references(() => roles.id, { onDelete: "cascade" }).notNull(),
  pageId: varchar("page_id", { length: 36 }).references(() => pages.id, { onDelete: "cascade" }).notNull(), canView: boolean("can_view").default(false).notNull(),
  canEdit: boolean("can_edit").default(false).notNull(), canAdmin: boolean("can_admin").default(false).notNull(),
}, (t) => [uniqueIndex("permissions_role_page_uq").on(t.roleId, t.pageId)]);

export const contentBlocks = mysqlTable("content_blocks", {
  id: id("id").primaryKey(), pageId: varchar("page_id", { length: 36 }).references(() => pages.id, { onDelete: "cascade" }).notNull(),
  type: mysqlEnum("type", ["link", "text", "notice"]).notNull(), title: varchar("title", { length: 191 }).notNull(), body: text("body"), url: text("url"),
  position: int("position").default(0).notNull(), createdBy: varchar("created_by", { length: 36 }).references(() => users.id).notNull(),
  updatedBy: varchar("updated_by", { length: 36 }).references(() => users.id).notNull(), createdAt: timestamp("created_at").defaultNow().notNull(), updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => [index("content_blocks_page_position_idx").on(t.pageId, t.position)]);

export const sessions = mysqlTable("sessions", {
  id: id("id").primaryKey(), userId: varchar("user_id", { length: 36 }).references(() => users.id, { onDelete: "cascade" }).notNull(),
  tokenHash: varchar("token_hash", { length: 64 }).notNull(), csrfHash: varchar("csrf_hash", { length: 64 }).notNull(), ipHash: varchar("ip_hash", { length: 64 }),
  userAgent: varchar("user_agent", { length: 500 }), expiresAt: timestamp("expires_at").notNull(), revokedAt: timestamp("revoked_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(), lastSeenAt: timestamp("last_seen_at").defaultNow().notNull(),
}, (t) => [uniqueIndex("sessions_token_uq").on(t.tokenHash), index("sessions_user_idx").on(t.userId)]);

export const auditLogs = mysqlTable("audit_logs", {
  id: id("id").primaryKey(), occurredAt: timestamp("occurred_at").defaultNow().notNull(), actorUserId: varchar("actor_user_id", { length: 36 }).references(() => users.id),
  eventType: varchar("event_type", { length: 191 }).notNull(), targetType: varchar("target_type", { length: 191 }), targetId: varchar("target_id", { length: 191 }),
  success: boolean("success").notNull(), ipHash: varchar("ip_hash", { length: 64 }), userAgent: varchar("user_agent", { length: 500 }),
  metadata: json("metadata").$type<Record<string, unknown>>().$defaultFn(() => ({})).notNull(),
}, (t) => [index("audit_logs_time_idx").on(t.occurredAt), index("audit_logs_actor_idx").on(t.actorUserId)]);

export const loginAttempts = mysqlTable("login_attempts", {
  keyHash: varchar("key_hash", { length: 64 }).primaryKey(), attempts: int("attempts").default(0).notNull(),
  windowStartedAt: timestamp("window_started_at").defaultNow().notNull(), blockedUntil: timestamp("blocked_until"),
});
