import { demoSeedEnabled } from "../env";
import { seedMemory } from "../seed";
import { serviceClient } from "../supabase";
import { MemoryRepo } from "./memory";
import { SqlRepo } from "./sql";
import type { CommerceRepo } from "./types";

export type { CommerceRepo } from "./types";

// Kept on globalThis so every route in one server process shares one store
// (Next loads route modules separately, and reloads them in development).
const store = globalThis as typeof globalThis & { __ipheRepo?: { key: string; repo: Promise<CommerceRepo>; cls?: unknown } };

async function build(): Promise<CommerceRepo> {
  const client = serviceClient();
  if (client) {
    return new SqlRepo(async (fn, payload) => {
      const { data, error } = await client.rpc(fn, { payload });
      if (error) {
        throw Object.assign(new Error(`ipheclan.${fn}: ${error.message}`), { code: error.code });
      }
      return data;
    });
  }
  const repo = new MemoryRepo();
  await seedMemory(repo, { demo: demoSeedEnabled() });
  return repo;
}

/**
 * Supabase when SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set, otherwise
 * the in-memory store (data lost on restart; for local development only).
 *
 * The store is rebuilt if the database settings change (editing .env.local
 * while the dev server runs), and a failed attempt is never kept: otherwise
 * one bad setting would stick until the server was restarted.
 */
export function getRepo(): Promise<CommerceRepo> {
  const key = `${process.env.SUPABASE_URL ?? ""}|${(process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").length}`;
  // The database store holds no data of its own, so it is also rebuilt when
  // its code is reloaded. Otherwise a dev server running since before an edit
  // keeps the old object, and anything new is "not a function".
  const stale = !!process.env.SUPABASE_URL && store.__ipheRepo?.cls !== SqlRepo;
  if (store.__ipheRepo?.key !== key || stale) {
    const repo = build();
    store.__ipheRepo = { key, repo, cls: SqlRepo };
    repo.catch(() => {
      if (store.__ipheRepo?.repo === repo) store.__ipheRepo = undefined;
    });
  }
  return store.__ipheRepo.repo;
}
