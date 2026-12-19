import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const SCHEMA = readFileSync("supabase/schema.sql", "utf8");

describe("supabase/schema.sql", () => {
  let db: PGlite;
  beforeAll(async () => {
    db = new PGlite();
    await db.exec("create role anon; create role authenticated; create role service_role;");
    await db.exec(SCHEMA);
  });

  it("can be pasted and run a second time without error or duplicate rows", async () => {
    await db.exec(SCHEMA);
    const events = await db.query<{ n: number }>("select count(*)::int as n from ipheclan.events");
    const products = await db.query<{ n: number }>("select count(*)::int as n from ipheclan.products");
    expect(events.rows[0].n).toBe(1);
    expect(products.rows[0].n).toBe(1);
  });

  it("seeds nothing public: one draft event flagged TODO-CLIENT, one draft ticket", async () => {
    const event = await db.query<{ status: string; client_todo: string; starts_at: string | null; venue: string | null }>(
      "select status, client_todo, starts_at, venue from ipheclan.events"
    );
    expect(event.rows[0].status).toBe("draft");
    expect(event.rows[0].client_todo).toMatch(/^TODO-CLIENT/);
    expect(event.rows[0].starts_at).toBeNull();
    expect(event.rows[0].venue).toBeNull();

    const ticket = await db.query<{ status: string; price_minor: number; stock: number }>(
      "select status, price_minor, stock from ipheclan.products"
    );
    expect(ticket.rows[0]).toMatchObject({ status: "draft", price_minor: 0, stock: 0 });

    const settings = await db.query<{ shop_visible: boolean }>("select shop_visible from ipheclan.settings");
    expect(settings.rows[0].shop_visible).toBe(false);
  });

  it("has row level security on every table and no policies", async () => {
    const open = await db.query(
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'ipheclan' and c.relkind = 'r' and not c.relrowsecurity`
    );
    expect(open.rows).toEqual([]);
    const policies = await db.query("select 1 from pg_policies where schemaname = 'ipheclan'");
    expect(policies.rows).toEqual([]);
  });

  it("gives the public roles nothing and the service role the functions", async () => {
    for (const role of ["anon", "authenticated"]) {
      const res = await db.query<{ usage: boolean; fn: boolean; tbl: boolean }>(
        `select has_schema_privilege($1, 'ipheclan', 'usage') as usage,
                has_function_privilege($1, 'ipheclan.create_order(jsonb)', 'execute') as fn,
                has_table_privilege($1, 'ipheclan.customers', 'select') as tbl`,
        [role]
      );
      expect(res.rows[0]).toEqual({ usage: false, fn: false, tbl: false });
    }
    const svc = await db.query<{ usage: boolean; fn: boolean }>(
      `select has_schema_privilege('service_role', 'ipheclan', 'usage') as usage,
              has_function_privilege('service_role', 'ipheclan.create_order(jsonb)', 'execute') as fn`
    );
    expect(svc.rows[0]).toEqual({ usage: true, fn: true });
  });

  it("refuses to let stock go negative even if code tries", async () => {
    await expect(
      db.exec("update ipheclan.products set stock = -1")
    ).rejects.toThrow(/check constraint/);
  });
});
