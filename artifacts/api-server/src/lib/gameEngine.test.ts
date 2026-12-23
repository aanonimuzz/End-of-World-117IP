import assert from "node:assert/strict";
import { after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db, gameRoomsTable, gameSubmissionsTable, pool } from "@workspace/db";
import { canAccessRoom, canSubmitForRound } from "./authorization";
import { ALL_EDGES, BRANCHES, TEAMS } from "./gameConfig";
import { capacityCost, resolveRound, type TeamDecision } from "./gameEngine";
import { simulateSandbox } from "./sandboxBots";

function testState() {
  return {
    teams: TEAMS.map((team) => ({ id: team.id, name: team.name, gc: 10, members: 0 })),
    branches: BRANCHES.map((branch) => ({
      id: branch.id,
      name: branch.name,
      teamId: branch.teamId,
      capacity: 0,
      collapsed: false,
    })),
    feed: [],
    resolvedRounds: [],
    incomeAppliedThrough: 0,
    roundEndsAt: null,
  };
}

function noOpDecisions(): TeamDecision[] {
  return TEAMS.map((team) => ({
    teamId: team.id,
    investments: [],
    aidToTeamId: null,
    aidAmount: 0,
  }));
}

test("GC ledger uses the supplied cumulative capacity curve", () => {
  assert.equal(capacityCost(0, 5), 5);
  assert.equal(capacityCost(5, 7), 4);
});

test("a team cannot invest in another team's branch", () => {
  const decisions = noOpDecisions();
  decisions[0].investments = [{ branchId: "HA", capacity: 1 }];
  assert.throws(
    () => resolveRound(testState(), "Beginner", {}, decisions),
    /assigned branches/,
  );
});

test("simultaneous resolution applies costs and reports raw GDS separately", () => {
  const decisions = noOpDecisions();
  decisions[0].investments = [{ branchId: "PA", capacity: 5 }];
  const result = resolveRound(testState(), "Beginner", {}, decisions, 0);
  assert.equal(result.ledger.costs["P01"], 5);
  assert.equal(result.state.teams.find((team) => team.id === "P01")?.gc, 5);
  assert.equal(result.state.branches.find((branch) => branch.id === "PA")?.capacity, 5);
  assert.equal(result.ledger.rawGdsPoints, 10);
});

test("collapse is immediate and causes only one negative-edge spillover wave", () => {
  const state = testState();
  for (const branch of state.branches) branch.capacity = 10;
  state.branches.find((branch) => branch.id === "PA")!.capacity = 1;
  const result = resolveRound(state, "Beginner", {}, noOpDecisions(), 1);
  assert.ok(result.ledger.collapses.includes("PA"));
  assert.equal(result.state.branches.find((branch) => branch.id === "PA")?.capacity, 0);
  assert.ok((result.state.branches.find((branch) => branch.id === "MA")?.capacity ?? 10) <= 7);
  assert.equal(result.state.branches.find((branch) => branch.id === "PA")?.collapsed, true);
});

test("configured graph contains 24 positive and 25 negative directed edges", () => {
  assert.equal(BRANCHES.length, 24);
  assert.equal(ALL_EDGES.filter((edge) => edge.kind === "positive").length, 24);
  assert.equal(ALL_EDGES.filter((edge) => edge.kind === "negative").length, 25);
});

test("room access and rotating authorized submitter rules are explicit", () => {
  assert.equal(canAccessRoom("teacher", "teacher", false), true);
  assert.equal(canAccessRoom("teacher", "outsider", false), false);
  assert.equal(canAccessRoom("teacher", "student", true), true);
  assert.equal(canSubmitForRound(0, 2, 1), true);
  assert.equal(canSubmitForRound(1, 2, 1), false);
  assert.equal(canSubmitForRound(1, 2, 2), true);
  assert.equal(canSubmitForRound(5, 1, 1), true);
});

test("solo sandbox bots are seeded, deterministic, and run without persistence", () => {
  const first = simulateSandbox("Normal", 3, "classroom-seed");
  const repeated = simulateSandbox("Normal", 3, "classroom-seed");
  const changedSeed = simulateSandbox("Normal", 3, "different-seed");
  assert.deepEqual(first, repeated);
  assert.notDeepEqual(first.plans, changedSeed.plans);
  assert.equal(first.teams.length, 6);
  assert.equal(first.branches.length, 24);
  assert.equal(first.round, 3);
});

test("concurrent same-team submissions cannot create duplicate phase rows", async (t) => {
  const id = randomUUID();
  const code = randomUUID().slice(0, 8).toUpperCase();
  t.after(async () => {
    await db.delete(gameRoomsTable).where(eq(gameRoomsTable.id, id));
  });
  await db.insert(gameRoomsTable).values({
    id,
    code,
    title: "Automated isolated test",
    difficulty: "Beginner",
    ownerUserId: "test-owner",
    state: testState(),
  });
  const attempts = await Promise.all(
    ["concurrent-a", "concurrent-b"].map((idempotencyKey) =>
      db
        .insert(gameSubmissionsTable)
        .values({
          roomId: id,
          teamId: "P01",
          round: 0,
          phase: "assistance",
          idempotencyKey,
          payload: { requestFromTeamId: null, requestBranchId: null },
          submitted: true,
          submittedBy: "test-student",
        })
        .onConflictDoNothing()
        .returning(),
    ),
  );
  assert.equal(attempts.flat().length, 1);
  const rows = await db
    .select()
    .from(gameSubmissionsTable)
    .where(and(eq(gameSubmissionsTable.roomId, id), eq(gameSubmissionsTable.teamId, "P01")));
  assert.equal(rows.length, 1);
});

after(async () => {
  await pool.end();
});
