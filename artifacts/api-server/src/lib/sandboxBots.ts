import type { RoomGameState } from "@workspace/db";
import { ALL_EDGES, BRANCHES, DIFFICULTIES, NEGATIVE_EDGES, POSITIVE_EDGES, TEAMS, type BranchId, type Difficulty } from "./gameConfig";
import { beginRound, capacityCost, resolveRound, type TeamDecision } from "./gameEngine";

function seedHash(seed: string): number {
  let hash = 2_166_136_261;
  for (let i = 0; i < seed.length; i++) {
    hash = Math.imul(hash ^ seed.charCodeAt(i), 16_777_619);
  }
  return hash >>> 0;
}

export function simulateSandbox(difficulty: Difficulty, targetRound: number, seed: string) {
  const config = DIFFICULTIES[difficulty];
  let state: RoomGameState = {
    teams: TEAMS.map((team) => ({
      id: team.id,
      name: team.name,
      gc: config.startingGc,
      members: 0,
    })),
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
  const baseSeed = seedHash(seed);
  let finalPlans: Array<{ teamId: string; branchId: string; targetCapacity: number; cost: number }> = [];
  let rawGdsPoints = 0;

  for (let round = 0; round <= targetRound; round++) {
    if (round > 0) state = beginRound(state, difficulty, round);
    const decisions: TeamDecision[] = [];
    finalPlans = [];
    for (let teamIndex = 0; teamIndex < TEAMS.length; teamIndex++) {
      const team = TEAMS[teamIndex];
      const owned = BRANCHES.filter((branch) => branch.teamId === team.id);
      const selected = owned[(baseSeed + teamIndex * 37 + round * 13) % owned.length];
      const branch = state.branches.find((item) => item.id === selected.id)!;
      const current = branch.capacity;
      let expectedDecay = round === 0 ? 0 : selected.standardDecay;
      if (round > 0) {
        if (current >= 5) expectedDecay -= 1;
        if (POSITIVE_EDGES.some((edge) =>
          edge.target === branch.id &&
          (state.branches.find((item) => item.id === edge.source)?.capacity ?? 0) >= 9
        )) expectedDecay -= 1;
        if (current > 0) expectedDecay += 1;
        for (const edge of NEGATIVE_EDGES) {
          if (
            edge.target === branch.id &&
            (state.branches.find((item) => item.id === edge.source)?.capacity ?? 0) < 3
          ) expectedDecay += 1;
        }
        expectedDecay = Math.max(0, expectedDecay);
      }
      const resilienceStep = round === 0 ? 3 : current > 0 ? Math.max(1, expectedDecay) : expectedDecay + 1;
      const target = Math.min(10, current + resilienceStep);
      const cost = capacityCost(current, target);
      const canAfford = (state.teams.find((item) => item.id === team.id)?.gc ?? 0) >= cost;
      const plannedCapacity = canAfford ? target : current;
      finalPlans.push({
        teamId: team.id,
        branchId: branch.id,
        targetCapacity: plannedCapacity,
        cost: canAfford ? cost : 0,
      });
      decisions.push({
        teamId: team.id,
        investments: canAfford ? [{ branchId: branch.id as BranchId, capacity: target }] : [],
        aidToTeamId: null,
        aidAmount: 0,
      });
    }
    const result = resolveRound(state, difficulty, {}, decisions, round);
    state = result.state;
    state.resolvedRounds.push(round);
    rawGdsPoints = result.ledger.rawGdsPoints;
    state.feed.unshift(
      `Round ${round}: deterministic bot plans resolved; ${rawGdsPoints} raw GDS points.`,
    );
  }

  return {
    difficulty,
    round: targetRound,
    seed,
    teams: state.teams.map((team) => ({ ...team, submitted: true })),
    branches: state.branches,
    edges: ALL_EDGES,
    plans: finalPlans,
    feed: state.feed.slice(0, 12),
    rawGdsPoints,
  };
}
