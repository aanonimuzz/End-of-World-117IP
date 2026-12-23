import {
  BRANCHES,
  DIFFICULTIES,
  GC_COST_BY_CAPACITY,
  GDS_POINTS_BY_CAPACITY,
  NEGATIVE_EDGES,
  POSITIVE_EDGES,
  type Difficulty,
  type BranchId,
} from "./gameConfig";
import type { RoomGameState } from "@workspace/db";

export type AssistanceRequest = {
  branchId: BranchId;
};

export type TeamDecision = {
  teamId: string;
  investments: Array<{ branchId: BranchId; capacity: number }>;
  aidToTeamId: string | null;
  aidAmount: number;
};

export type ResolutionResult = {
  state: RoomGameState;
  ledger: {
    costs: Record<string, number>;
    transfers: Array<{ from: string; to: string; amount: number }>;
    collapses: string[];
    gdsPoints: Record<string, number>;
    rawGdsPoints: number;
  };
};

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

export function capacityCost(from: number, to: number): number {
  assert(Number.isInteger(from) && Number.isInteger(to), "Capacity must be an integer.");
  assert(from >= 0 && from <= 10 && to >= from && to <= 10, "Invalid capacity change.");
  return GC_COST_BY_CAPACITY[to] - GC_COST_BY_CAPACITY[from];
}

export function developmentPoints(capacity: number): number {
  assert(Number.isInteger(capacity) && capacity >= 0 && capacity <= 10, "Invalid capacity.");
  return GDS_POINTS_BY_CAPACITY[capacity];
}

export function beginRound(
  source: RoomGameState,
  difficulty: Difficulty,
  round: number,
): RoomGameState {
  const state = structuredClone(source);
  if (round === 0 || round <= state.incomeAppliedThrough) return state;
  const rules = DIFFICULTIES[difficulty];
  for (const team of state.teams) {
    const branches = state.branches.filter((branch) => branch.teamId === team.id);
    const productivity = branches.reduce(
      (sum, branch) => sum + Math.max(0, branch.capacity - 6),
      0,
    );
    const unresolved = branches.filter((branch) => branch.capacity === 0).length;
    const income = Math.max(0, rules.income + productivity - unresolved);
    const total = team.gc + income;
    team.gc = Math.min(total, rules.reserveCap);
    if (total > rules.reserveCap) {
      state.feed.unshift(
        `${team.name}: ${total - rules.reserveCap} GC overflow was discarded at the reserve cap.`,
      );
    }
  }
  state.incomeAppliedThrough = round;
  return state;
}

export function resolveRound(
  source: RoomGameState,
  difficulty: Difficulty,
  assistance: Record<string, AssistanceRequest | null>,
  decisions: TeamDecision[],
  round = 1,
): ResolutionResult {
  assert(decisions.length === 6, "All six teams must submit a final decision.");
  const teamIds = source.teams.map((team) => team.id);
  assert(new Set(decisions.map((item) => item.teamId)).size === 6, "Duplicate team decision.");
  assert(teamIds.every((id) => decisions.some((decision) => decision.teamId === id)), "Missing team decision.");

  const state = structuredClone(source);
  const originalCapacities = new Map(
    source.branches.map((branch) => [branch.id, branch.capacity]),
  );
  const originalGc = new Map(source.teams.map((team) => [team.id, team.gc]));
  const costs: Record<string, number> = Object.fromEntries(teamIds.map((id) => [id, 0]));
  const targets = new Map<string, number>();

  for (const decision of decisions) {
    assert(Array.isArray(decision.investments), "Investments must be an array.");
    assert(
      decision.aidToTeamId === null || teamIds.includes(decision.aidToTeamId),
      "Aid recipient is not a team in this room.",
    );
    assert(Number.isInteger(decision.aidAmount) && decision.aidAmount >= 0, "Aid must be a non-negative integer.");
    assert(
      (decision.aidToTeamId === null) === (decision.aidAmount === 0),
      "Choose one aid recipient or set aid to none.",
    );
    if (decision.aidToTeamId) {
      assert(decision.aidToTeamId !== decision.teamId, "A team cannot transfer GC to itself.");
      const request = assistance[decision.aidToTeamId];
      assert(request, "The recipient did not request assistance.");
    }

    const seenBranches = new Set<string>();
    for (const investment of decision.investments) {
      assert(!seenBranches.has(investment.branchId), "A branch can only appear once in an investment plan.");
      seenBranches.add(investment.branchId);
      const branch = source.branches.find((item) => item.id === investment.branchId);
      const config = BRANCHES.find((item) => item.id === investment.branchId);
      assert(branch && config, "Unknown branch.");
      assert(config.teamId === decision.teamId, "Teams may only invest in their assigned branches.");
      assert(!branch.collapsed, "Ordinary investment is blocked for collapsed branches.");
      const cost = capacityCost(branch.capacity, investment.capacity);
      costs[decision.teamId] += cost;
      targets.set(branch.id, investment.capacity);
    }
    assert(
      costs[decision.teamId] + decision.aidAmount <= (originalGc.get(decision.teamId) ?? 0),
      "Investment and aid exceed available GC. Incoming aid cannot be reused this round.",
    );
  }

  const incomingCount = new Map(teamIds.map((id) => [id, 0]));
  for (const decision of decisions) {
    if (decision.aidToTeamId) {
      incomingCount.set(
        decision.aidToTeamId,
        (incomingCount.get(decision.aidToTeamId) ?? 0) + 1,
      );
    }
  }
  assert([...incomingCount.values()].every((count) => count <= 2), "A team may receive assistance from at most two teams per round.");

  const transfers: ResolutionResult["ledger"]["transfers"] = [];
  for (const decision of decisions) {
    const sender = state.teams.find((team) => team.id === decision.teamId)!;
    sender.gc -= costs[decision.teamId] + decision.aidAmount;
    if (decision.aidToTeamId && decision.aidAmount > 0) {
      transfers.push({
        from: decision.teamId,
        to: decision.aidToTeamId,
        amount: decision.aidAmount,
      });
    }
  }

  const priorCapacity = (id: string) => originalCapacities.get(id) ?? 0;
  const newlyCollapsed: string[] = [];
  for (const branch of state.branches) {
    const previous = priorCapacity(branch.id);
    const plannedCapacity = targets.get(branch.id) ?? previous;
    if (round === 0) {
      branch.capacity = plannedCapacity;
      continue;
    }
    let decay = BRANCHES.find((item) => item.id === branch.id)?.standardDecay ?? 0;
    if (previous >= 5) decay -= 1;
    if (POSITIVE_EDGES.some((edge) => edge.target === branch.id && priorCapacity(edge.source) >= 9)) {
      decay -= 1;
    }
    if (previous > 0) decay += 1;
    for (const edge of NEGATIVE_EDGES) {
      if (edge.target === branch.id && priorCapacity(edge.source) < 3) decay += 1;
    }
    decay = Math.max(0, decay);
    branch.capacity = Math.max(0, plannedCapacity - decay);
    if (previous > 0 && branch.capacity === 0) {
      branch.collapsed = true;
      newlyCollapsed.push(branch.id);
    }
  }

  // Collapse spillovers are applied once and never cascade in this resolution.
  for (const collapsedId of newlyCollapsed) {
    for (const edge of NEGATIVE_EDGES) {
      if (edge.source !== collapsedId) continue;
      const target = state.branches.find((branch) => branch.id === edge.target);
      if (target && target.capacity > 0) target.capacity -= 1;
    }
  }

  for (const transfer of transfers) {
    const recipient = state.teams.find((team) => team.id === transfer.to)!;
    recipient.gc += transfer.amount;
  }

  for (const decision of decisions) {
    const request = assistance[decision.teamId];
    if (request) {
      assert(
        BRANCHES.some((branch) => branch.id === request.branchId && branch.teamId === decision.teamId),
        "Assistance can only target the requesting team's branch.",
      );
    }
  }

  const gdsPoints: Record<string, number> = {};
  for (const team of state.teams) {
    gdsPoints[team.id] = state.branches
      .filter((branch) => branch.teamId === team.id)
      .reduce((sum, branch) => sum + developmentPoints(branch.capacity), 0);
  }
  const rawGdsPoints = Object.values(gdsPoints).reduce((sum, points) => sum + points, 0);
  state.feed.unshift(
    `Round resolved: ${newlyCollapsed.length} new collapse${newlyCollapsed.length === 1 ? "" : "s"}; ${transfers.length} assistance transfer${transfers.length === 1 ? "" : "s"}.`,
  );
  return {
    state,
    ledger: { costs, transfers, collapses: newlyCollapsed, gdsPoints, rawGdsPoints },
  };
}
