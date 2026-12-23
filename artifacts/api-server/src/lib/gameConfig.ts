export const DIFFICULTIES = {
  Beginner: { startingGc: 36, income: 12, reserveCap: 12, minutes: 15 },
  Easy: { startingGc: 32, income: 10, reserveCap: 10, minutes: 12 },
  Normal: { startingGc: 28, income: 9, reserveCap: 8, minutes: 8 },
  Intermediate: { startingGc: 25, income: 8, reserveCap: 6, minutes: 8 },
  Hard: { startingGc: 24, income: 7, reserveCap: 4, minutes: 7 },
  Survival: { startingGc: 24, income: 5, reserveCap: 2, minutes: 6 },
} as const;

export type Difficulty = keyof typeof DIFFICULTIES;

export const GC_COST_BY_CAPACITY = [0, 1, 2, 3, 4, 5, 7, 9, 11, 14, 17];
export const GDS_POINTS_BY_CAPACITY = [0, 1, 2, 4, 6, 10, 13, 18, 24, 32, 45];

export const TEAMS = [
  { id: "P01", name: "Poverty" },
  { id: "H02", name: "Hunger" },
  { id: "M03", name: "Health" },
  { id: "W06", name: "Water" },
  { id: "R12", name: "Consumption" },
  { id: "C13", name: "Climate" },
] as const;

const branchNames = {
  P01: [
    "Social Protection",
    "Livelihood & Income Security",
    "Basic Services & Affordability",
    "Economic & Disaster Resilience",
  ],
  H02: [
    "Sustainable Agriculture",
    "Food Reserves & Market Stability",
    "Food Access & Distribution",
    "Nutrition Security",
  ],
  M03: [
    "Universal Healthcare Access",
    "Essential Medicines & Vaccines",
    "Healthcare Workforce",
    "Disease Prevention & Public Health",
  ],
  W06: [
    "Safe Drinking Water",
    "Sanitation & Hygiene",
    "Water Treatment & Recycling",
    "Water Efficiency & Ecosystems",
  ],
  R12: [
    "Resource Efficiency & Circular Economy",
    "Food Loss & Waste Prevention",
    "Waste & Pollution Management",
    "Responsible Production & Consumer Behaviour",
  ],
  C13: [
    "Mitigation & Emissions Reduction",
    "Adaptation & Disaster Preparedness",
    "Climate Policy & Finance",
    "Climate Education & Early Warning",
  ],
} as const;

export type BranchId =
  | "PA" | "PB" | "PC" | "PD"
  | "HA" | "HB" | "HC" | "HD"
  | "MA" | "MB" | "MC" | "MD"
  | "WA" | "WB" | "WC" | "WD"
  | "RA" | "RB" | "RC" | "RD"
  | "CA" | "CB" | "CC" | "CD";

export const BRANCHES = TEAMS.flatMap((team) =>
  branchNames[team.id].map((name, index) => ({
    id: `${team.id[0]}${String.fromCharCode(65 + index)}` as BranchId,
    name,
    teamId: team.id,
    standardDecay:
      team.id === "M03"
        ? [2, 2, 1, 1][index]
        : team.id === "W06"
          ? [2, 1, 2, 1][index]
          : team.id === "C13"
            ? [2, 2, 1, 1][index]
            : [1, 2, 2, 1][index],
  })),
);

const positivePairs = [
  "PA>MA", "PB>RD", "PC>WA", "PD>CB",
  "HA>CA", "HB>RB", "HC>PA", "HD>MD",
  "MA>PB", "MB>PD", "MC>CB", "MD>WB",
  "WA>PC", "WB>MD", "WC>RA", "WD>HA",
  "RA>CA", "RB>HB", "RC>WC", "RD>CA",
  "CA>MD", "CB>HA", "CC>RD", "CD>PD",
] as const;

const negativePairs = [
  "PA>MA", "MA>PB", "PA>HC", "HD>PB", "PC>WA", "WA>PC",
  "PB>RD", "RA>PC", "PB>CC", "CB>PD", "HD>MD", "MD>HA",
  "HA>WD", "WD>HA", "HB>RB", "RB>HB", "HA>CA", "CB>HA",
  "MD>WB", "WB>MD", "WC>RA", "RC>WC", "RA>CA", "CC>RD",
  "CB>WA",
] as const;

const parsePairs = (pairs: readonly string[]) =>
  pairs.map((pair) => {
    const [source, target] = pair.split(">") as [BranchId, BranchId];
    return { source, target };
  });

export const POSITIVE_EDGES = parsePairs(positivePairs);
export const NEGATIVE_EDGES = parsePairs(negativePairs);
export const ALL_EDGES = [
  ...POSITIVE_EDGES.map((edge) => ({ ...edge, kind: "positive" as const })),
  ...NEGATIVE_EDGES.map((edge) => ({ ...edge, kind: "negative" as const })),
];

export const GOALS = [
  "No Poverty", "Zero Hunger", "Good Health and Well-Being",
  "Quality Education", "Gender Equality", "Clean Water and Sanitation",
  "Affordable and Clean Energy", "Decent Work and Economic Growth",
  "Industry, Innovation and Infrastructure", "Reduced Inequalities",
  "Sustainable Cities and Communities", "Responsible Consumption and Production",
  "Climate Action", "Life Below Water", "Life on Land",
  "Peace, Justice and Strong Institutions", "Partnerships for the Goals",
] as const;

export const GOALS_ZH = [
  "消除貧窮", "消除飢餓", "健康與福祉", "優質教育", "性別平等",
  "淨水與衛生", "可負擔的潔淨能源", "合適的工作與經濟成長",
  "產業、創新與基礎建設", "減少不平等", "永續城鄉",
  "責任消費與生產", "氣候行動", "保育海洋生態", "保育陸域生態",
  "和平、正義與健全制度", "多元夥伴關係",
] as const;

export const PROVISIONAL_RULES = [
  "Tier II perk effects are not specified in the supplied rules and remain unimplemented.",
  "Mastery perks and the full composite GDS formula are pending; raw branch points are separate.",
  "No verified chance-card catalog is included yet. Card effects and evidence must not be invented.",
  "Current first slice does not implement loans, reconstruction, liquidation, or final recovery attribution.",
  "History charts and round-by-round recovery attribution are not implemented.",
  "Automatic clock expiry, midnight game end, and difficulty-specific collapse and critical-team clock penalties are not implemented.",
  "Interactive graph overlays for aid, active perks, crisis spillovers, and projections are incomplete.",
] as const;
