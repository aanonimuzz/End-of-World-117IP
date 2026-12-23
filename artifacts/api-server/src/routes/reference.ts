import { Router, type IRouter } from "express";
import { GetReferenceCatalogResponse } from "@workspace/api-zod";
import {
  BRANCHES,
  DIFFICULTIES,
  ALL_EDGES,
  GC_COST_BY_CAPACITY,
  GDS_POINTS_BY_CAPACITY,
  GOALS,
  GOALS_ZH,
  PROVISIONAL_RULES,
  TEAMS,
} from "../lib/gameConfig";

const router: IRouter = Router();

router.get("/reference", (_req, res): void => {
  const goals = GOALS.map((name, index) => ({
    number: index + 1,
    name,
    nameZh: GOALS_ZH[index],
    url: `https://sdgs.un.org/goals/goal${index + 1}`,
  }));
  const perks = [
    {
      tier: "Tier I",
      unlockRule: "Prior closing capacity ≥ 5 on the same branch.",
      cost: "Not specified in the supplied rules.",
      effect: "Reduce that branch's standard decay by 1.",
      status: "configured",
    },
    {
      tier: "Tier II",
      unlockRule: "Prior closing capacity ≥ 7 and current capacity ≥ 3; once per branch per game.",
      cost: "1–2 GC (exact mapping is not specified).",
      effect: "Restore capacity using an explicit branch mapping; the mapping is pending.",
      status: "provisional",
    },
    {
      tier: "Tier III",
      unlockRule: "A linked partner branch had prior closing capacity ≥ 9.",
      cost: "Not specified in the supplied rules.",
      effect: "Reduce the linked target branch's standard decay by 1.",
      status: "configured",
    },
    {
      tier: "Mastery",
      unlockRule: "Pending.",
      cost: "Pending.",
      effect: "Final mastery-perk rules were not supplied.",
      status: "provisional",
    },
  ];
  const response = GetReferenceCatalogResponse.parse({
    branches: BRANCHES.map(({ id, name, teamId, standardDecay }) => ({
      id,
      name,
      teamId,
      standardDecay,
    })),
    edges: ALL_EDGES,
    goals,
    difficulties: Object.fromEntries(
      Object.entries(DIFFICULTIES).map(([name, values]) => [name, { ...values }]),
    ),
    gcCost: GC_COST_BY_CAPACITY,
    gdsPoints: GDS_POINTS_BY_CAPACITY,
    perks,
    chanceCards: {
      expected: 102,
      configured: 0,
      probabilities: [25, 30, 20, 5, 15, 5],
      explanation:
        "The 102-card catalog is not configured. The listed probabilities are supplied design odds, not observed frequencies; no card effects or evidence are invented.",
    },
    provisionalRules: [
      ...PROVISIONAL_RULES,
      "UN SDG goal pages link to official targets; this library does not independently verify statistics or case studies.",
      "No sourced Taiwan case studies are included yet.",
      `The six configured teams are ${TEAMS.map((team) => team.name).join(", ")}.`,
    ],
  });
  res.json(response);
});

export default router;
