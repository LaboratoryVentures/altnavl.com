import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL ?? "mysql://build:build@127.0.0.1:3306/intranet";
const pool = mysql.createPool({
  uri: connectionString,
  connectionLimit: Number(process.env.DB_POOL_SIZE ?? 10),
  ssl: process.env.DB_SSL === "require" ? { rejectUnauthorized: true } : undefined,
  connectTimeout: 5000,
});

export const db = drizzle(pool, { schema, mode: "default" });
