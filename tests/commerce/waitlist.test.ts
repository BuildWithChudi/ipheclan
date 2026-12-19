import { describe, expect, it } from "vitest";
import { BACKENDS, buyer, seedEvent } from "./harness";

describe.each(BACKENDS)("waiting list on $name", ({ make }) => {
  it("lists who is waiting per item, marks only the people told, and never twice", async () => {
    const repo = await make();
    const { ticket } = await seedEvent(repo, { stock: 0 });
    const other = (await seedEvent(repo, { stock: 0 })).ticket;

    await repo.joinWaitlist({ productId: ticket.id, customer: buyer("Ada One") });
    await repo.joinWaitlist({ productId: ticket.id, customer: buyer("Bola Two") });
    await repo.joinWaitlist({ productId: other.id, customer: buyer("Ada One") });

    expect(await repo.listWaiting()).toHaveLength(3);
    const mine = await repo.listWaiting({ productId: ticket.id });
    expect(mine.map((w) => w.email).sort()).toEqual(["ada.one@example.com", "bola.two@example.com"]);
    expect(mine.every((w) => w.notifiedAt === null && w.productName === "Entry")).toBe(true);

    // Letter case in the address must not matter, and strangers are ignored.
    expect(await repo.markWaitlistNotified(ticket.id, ["ADA.one@example.com", "nobody@example.com"])).toBe(1);
    expect(await repo.markWaitlistNotified(ticket.id, ["ada.one@example.com"])).toBe(0);

    const after = await repo.listWaiting({ productId: ticket.id });
    expect(after.find((w) => w.email === "ada.one@example.com")?.notifiedAt).toBeTruthy();
    expect(after.find((w) => w.email === "bola.two@example.com")?.notifiedAt).toBeNull();
    // Being told about one item says nothing about the other.
    expect((await repo.listWaiting({ productId: other.id }))[0].notifiedAt).toBeNull();

    const ada = (await repo.listFans()).find((f) => f.email === "ada.one@example.com");
    expect(ada?.waitingFor).toEqual(["Entry", "Entry"]);
  });
});
