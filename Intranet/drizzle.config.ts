import { defineConfig } from "drizzle-kit";

export default defineConfig({
  out: "./drizzle-mariadb",
  schema: "./db/schema.ts",
  dialect: "mysql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "mysql://intranet:intranet@localhost:3306/intranet",
  },
});
