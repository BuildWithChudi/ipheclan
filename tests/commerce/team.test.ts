import { describe, expect, it } from "vitest";
import { BACKENDS } from "./harness";

describe.each(BACKENDS)("admin team on $name", ({ make }) => {
  it("adds, re-roles, finds and removes a team member, ignoring letter case", async () => {
    const repo = await make();
    expect(await repo.listTeam()).toEqual([]);

    const added = await repo.saveTeamMember("Door@Example.com", "door");
    expect(added).toMatchObject({ email: "door@example.com", role: "door" });
    expect((await repo.getTeamMember("DOOR@example.com"))?.role).toBe("door");

    await repo.saveTeamMember("door@example.com", "owner");
    const team = await repo.listTeam();
    expect(team).toHaveLength(1);
    expect(team[0].role).toBe("owner");

    await repo.removeTeamMember("Door@example.com");
    expect(await repo.getTeamMember("door@example.com")).toBeNull();
    expect(await repo.listTeam()).toEqual([]);
  });
});
