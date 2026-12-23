import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export type RoomGameState = {
  teams: Array<{ id: string; name: string; gc: number; members: number }>;
  branches: Array<{
    id: string;
    name: string;
    teamId: string;
    capacity: number;
    collapsed: boolean;
  }>;
  feed: string[];
  resolvedRounds: number[];
  incomeAppliedThrough: number;
  roundEndsAt: string | null;
};

export type GameSubmissionSnapshot = {
  teamId: string;
  round: number;
  phase: string;
  idempotencyKey: string;
  payload: Record<string, unknown>;
  submitted: boolean;
  submittedBy: string;
};

export const gameRoomsTable = pgTable(
  "game_rooms",
  {
    id: text("id").primaryKey(),
    code: text("code").notNull(),
    title: text("title").notNull(),
    difficulty: text("difficulty").notNull(),
    status: text("status").notNull().default("lobby"),
    currentRound: integer("current_round").notNull().default(0),
    ownerUserId: text("owner_user_id").notNull(),
    state: jsonb("state").$type<RoomGameState>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [uniqueIndex("game_rooms_code_unique").on(table.code)],
);

export const gameMembersTable = pgTable(
  "game_members",
  {
    id: serial("id").primaryKey(),
    roomId: text("room_id")
      .notNull()
      .references(() => gameRoomsTable.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    teamId: text("team_id").notNull(),
    seat: integer("seat").notNull(),
    role: text("role").notNull().default("student"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("game_members_room_user_unique").on(table.roomId, table.userId),
    uniqueIndex("game_members_room_team_seat_unique").on(
      table.roomId,
      table.teamId,
      table.seat,
    ),
  ],
);

export const gameCredentialsTable = pgTable(
  "game_credentials",
  {
    id: serial("id").primaryKey(),
    roomId: text("room_id")
      .notNull()
      .references(() => gameRoomsTable.id, { onDelete: "cascade" }),
    teamId: text("team_id").notNull(),
    seat: integer("seat").notNull(),
    tokenHash: text("token_hash").notNull(),
    usedBy: text("used_by"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("game_credentials_room_token_unique").on(
      table.roomId,
      table.tokenHash,
    ),
    uniqueIndex("game_credentials_room_team_seat_unique").on(
      table.roomId,
      table.teamId,
      table.seat,
    ),
  ],
);

export const gameSubmissionsTable = pgTable(
  "game_submissions",
  {
    id: serial("id").primaryKey(),
    roomId: text("room_id")
      .notNull()
      .references(() => gameRoomsTable.id, { onDelete: "cascade" }),
    teamId: text("team_id").notNull(),
    round: integer("round").notNull(),
    phase: text("phase").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    submitted: boolean("submitted").notNull().default(false),
    submittedBy: text("submitted_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("game_submissions_team_phase_unique").on(
      table.roomId,
      table.teamId,
      table.round,
      table.phase,
    ),
    uniqueIndex("game_submissions_idempotency_unique").on(
      table.roomId,
      table.idempotencyKey,
    ),
  ],
);

export const gameCheckpointsTable = pgTable("game_checkpoints", {
  id: serial("id").primaryKey(),
  roomId: text("room_id")
    .notNull()
    .references(() => gameRoomsTable.id, { onDelete: "cascade" }),
  currentRound: integer("current_round").notNull(),
  roomStatus: text("room_status").notNull(),
  state: jsonb("state").$type<RoomGameState>().notNull(),
  submissions: jsonb("submissions").$type<GameSubmissionSnapshot[]>().notNull(),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const gameTeacherClaimsTable = pgTable("game_teacher_claims", {
  id: integer("id").primaryKey().default(1),
  userId: text("user_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
