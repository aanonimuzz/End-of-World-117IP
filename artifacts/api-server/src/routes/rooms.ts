import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  ControlRoomBody,
  ControlRoomParams,
  ControlRoomResponse,
  CreateRoomCheckpointParams,
  CreateRoomCheckpointResponse,
  CreateRoomBody,
  CreateRoomResponse,
  GetPublicRoomParams,
  GetPublicRoomResponse,
  GetRoomWorkspaceParams,
  GetRoomWorkspaceResponse,
  IssueJoinCredentialsBody,
  IssueJoinCredentialsParams,
  IssueJoinCredentialsResponse,
  JoinRoomBody,
  JoinRoomResponse,
  ResolveRoomRoundParams,
  ResolveRoomRoundResponse,
  RestoreRoomCheckpointParams,
  RestoreRoomCheckpointResponse,
  SubmitTeamDecisionBody,
  SubmitTeamDecisionParams,
  SubmitTeamDecisionResponse,
} from "@workspace/api-zod";
import {
  db,
  gameCheckpointsTable,
  gameCredentialsTable,
  gameMembersTable,
  gameRoomsTable,
  gameSubmissionsTable,
  gameTeacherClaimsTable,
  type RoomGameState,
} from "@workspace/db";
import { requireSignedIn, userIdFromRequest } from "../middlewares/auth";
import { authorizedSeat, canAccessRoom, canSubmitForRound } from "../lib/authorization";
import {
  ALL_EDGES,
  BRANCHES,
  DIFFICULTIES,
  TEAMS,
  type BranchId,
  type Difficulty,
} from "../lib/gameConfig";
import { beginRound, resolveRound, type AssistanceRequest, type TeamDecision } from "../lib/gameEngine";

const router: IRouter = Router();
const teamIds: string[] = TEAMS.map((team) => team.id);

class RouteError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

function fail(res: Parameters<Parameters<typeof router.get>[1]>[1], error: unknown): void {
  const status = error instanceof RouteError ? error.status : 500;
  const message = error instanceof Error ? error.message : "Unexpected server error.";
  res.status(status).json({ error: status === 500 ? "The request could not be completed." : message });
}

function roomSummary(room: typeof gameRoomsTable.$inferSelect) {
  return {
    id: room.id,
    code: room.code,
    title: room.title,
    difficulty: room.difficulty,
    status: room.status,
    currentRound: room.currentRound,
    createdAt: room.createdAt.toISOString(),
  };
}

function newGameState(difficulty: Difficulty): RoomGameState {
  return {
    teams: TEAMS.map((team) => ({
      id: team.id,
      name: team.name,
      gc: DIFFICULTIES[difficulty].startingGc,
      members: 0,
    })),
    branches: BRANCHES.map((branch) => ({
      id: branch.id,
      name: branch.name,
      teamId: branch.teamId,
      capacity: 0,
      collapsed: false,
    })),
    feed: ["Room created. Round 0 allocation has not started."],
    resolvedRounds: [],
    incomeAppliedThrough: 0,
    roundEndsAt: null,
  };
}

async function getRoom(roomId: string) {
  const [room] = await db
    .select()
    .from(gameRoomsTable)
    .where(eq(gameRoomsTable.id, roomId))
    .limit(1);
  return room ?? null;
}

async function getMembership(roomId: string, userId: string) {
  const [member] = await db
    .select()
    .from(gameMembersTable)
    .where(and(eq(gameMembersTable.roomId, roomId), eq(gameMembersTable.userId, userId)))
    .limit(1);
  return member ?? null;
}

async function roomAccess(roomId: string, userId: string) {
  const room = await getRoom(roomId);
  if (!room) throw new RouteError("Room not found.", 404);
  const member = await getMembership(roomId, userId);
  const isTeacher = room.ownerUserId === userId;
  if (!canAccessRoom(room.ownerUserId, userId, Boolean(member))) {
    throw new RouteError("You are not a member of this room.", 403);
  }
  return { room, member, isTeacher };
}

async function workspaceFor(roomId: string, userId: string, credentials: Array<{
  teamId: string;
  seat: number;
  credential: string;
}> = []) {
  const { room, member, isTeacher } = await roomAccess(roomId, userId);
  const state = room.state;
  const checkpoints = isTeacher
    ? await db
        .select({
          id: gameCheckpointsTable.id,
          currentRound: gameCheckpointsTable.currentRound,
          roomStatus: gameCheckpointsTable.roomStatus,
          createdAt: gameCheckpointsTable.createdAt,
        })
        .from(gameCheckpointsTable)
        .where(eq(gameCheckpointsTable.roomId, roomId))
        .orderBy(desc(gameCheckpointsTable.createdAt))
    : [];
  const submittedRows = await db
    .select({ teamId: gameSubmissionsTable.teamId })
    .from(gameSubmissionsTable)
    .where(
      and(
        eq(gameSubmissionsTable.roomId, roomId),
        eq(gameSubmissionsTable.round, room.currentRound),
        eq(gameSubmissionsTable.phase, "decision"),
        eq(gameSubmissionsTable.submitted, true),
      ),
    );
  const submittedTeams = new Set(submittedRows.map((row) => row.teamId));
  const visibleTeams = state.teams.map((team) => ({
    ...team,
    gc: isTeacher || team.id === member?.teamId ? team.gc : null,
    submitted: submittedTeams.has(team.id),
  }));
  const visibleBranches = isTeacher
    ? state.branches
    : state.branches.filter((branch) => branch.teamId === member?.teamId);
  let privateDraft: Record<string, unknown> | null = null;
  if (member) {
    const ownSubmissions = await db
      .select()
      .from(gameSubmissionsTable)
      .where(
        and(
          eq(gameSubmissionsTable.roomId, roomId),
          eq(gameSubmissionsTable.teamId, member.teamId),
          eq(gameSubmissionsTable.round, room.currentRound),
        ),
      );
    privateDraft = Object.fromEntries(
      ownSubmissions.map((submission) => [
        submission.phase,
        { submitted: submission.submitted, payload: submission.payload },
      ]),
    );
  }
  const teamSize = state.teams.find((team) => team.id === member?.teamId)?.members ?? 0;
  const expectedSeat = authorizedSeat(room.currentRound, teamSize);
  return GetRoomWorkspaceResponse.parse({
    room: roomSummary(room),
    teams: visibleTeams,
    branches: visibleBranches,
    edges: ALL_EDGES,
    isTeacher,
    myTeamId: member?.teamId ?? null,
    mySeat: member?.seat ?? null,
    canSubmit: Boolean(member && member.seat === expectedSeat),
    pendingCredentials: credentials,
    feed: state.feed.slice(0, 20),
    checkpoints: checkpoints.map((checkpoint) => ({
      ...checkpoint,
      createdAt: checkpoint.createdAt.toISOString(),
    })),
    privateDraft,
  });
}

function requireUser(req: Parameters<Parameters<typeof router.get>[1]>[0], res: Parameters<Parameters<typeof router.get>[1]>[1]) {
  const userId = userIdFromRequest(req);
  if (!userId) {
    res.status(401).json({ error: "Sign in is required." });
    return null;
  }
  return userId;
}

function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function validateSubmissionPayload(
  phase: "assistance" | "decision",
  payload: Record<string, unknown>,
  teamId: string,
) {
  if (phase === "assistance") {
    const branchId = payload["requestBranchId"];
    if (branchId === null) return;
    if (
      typeof branchId !== "string" ||
      !BRANCHES.some((branch) => branch.id === branchId && branch.teamId === teamId)
    ) {
      throw new RouteError("Choose one of your own branches for assistance, or choose no assistance.");
    }
    return;
  }

  const investments = payload["investments"];
  const aidToTeamId = payload["aidToTeamId"];
  const aidAmount = payload["aidAmount"];
  if (!Array.isArray(investments)) throw new RouteError("Investments must be a list.");
  if (aidToTeamId !== null && (typeof aidToTeamId !== "string" || !teamIds.includes(aidToTeamId))) {
    throw new RouteError("Choose a valid aid recipient or none.");
  }
  if (!Number.isInteger(aidAmount) || (aidAmount as number) < 0) {
    throw new RouteError("Aid must be a non-negative whole number of GC.");
  }
  if ((aidToTeamId === null) !== (aidAmount === 0)) {
    throw new RouteError("Choose one aid recipient or set aid to none.");
  }
  const seen = new Set<string>();
  for (const row of investments) {
    if (!row || typeof row !== "object") throw new RouteError("Each investment must identify a branch and target capacity.");
    const item = row as Record<string, unknown>;
    const branchId = item["branchId"];
    const capacity = item["capacity"];
    if (
      typeof branchId !== "string" ||
      !BRANCHES.some((branch) => branch.id === branchId && branch.teamId === teamId) ||
      !Number.isInteger(capacity) ||
      (capacity as number) < 0 ||
      (capacity as number) > 10 ||
      seen.has(branchId)
    ) {
      throw new RouteError("An investment contains an invalid or duplicate branch.");
    }
    seen.add(branchId);
  }
}

async function resolveCurrentRound(roomId: string, userId: string) {
  return db.transaction(async (tx) => {
    const [room] = await tx
      .select()
      .from(gameRoomsTable)
      .where(eq(gameRoomsTable.id, roomId))
      .limit(1)
      .for("update");
    if (!room) throw new RouteError("Room not found.", 404);
    if (room.ownerUserId !== userId) throw new RouteError("Only this room's teacher can resolve it.", 403);
    const current = room.currentRound;
    if (room.state.resolvedRounds.includes(current)) return room;
    if (
      room.status === "paused" &&
      current > 0 &&
      room.state.resolvedRounds.includes(current - 1)
    ) {
      return room;
    }
    if (room.status !== "active") throw new RouteError("The room must be active to resolve the round.", 409);
    const rows = await tx
      .select()
      .from(gameSubmissionsTable)
      .where(and(eq(gameSubmissionsTable.roomId, roomId), eq(gameSubmissionsTable.round, current)));
    const assistanceRows = rows.filter((row) => row.phase === "assistance" && row.submitted);
    const decisionRows = rows.filter((row) => row.phase === "decision" && row.submitted);
    if (assistanceRows.length !== 6 || decisionRows.length !== 6) {
      throw new RouteError("All six teams must submit both phases before resolution.", 409);
    }
    const assistance: Record<string, AssistanceRequest | null> = {};
    for (const row of assistanceRows) {
      const payload = row.payload;
      const branchId = payload["requestBranchId"];
      assistance[row.teamId] = typeof branchId === "string"
        ? { branchId: branchId as BranchId }
        : null;
    }
    const decisions = decisionRows.map((row) => {
      const payload = row.payload;
      return {
        teamId: row.teamId,
        investments: payload["investments"] as Array<{ branchId: BranchId; capacity: number }>,
        aidToTeamId: payload["aidToTeamId"] as string | null,
        aidAmount: payload["aidAmount"] as number,
      };
    });
    const result = resolveRound(
      room.state,
      room.difficulty as Difficulty,
      assistance,
      decisions as TeamDecision[],
      current,
    );
    result.state.resolvedRounds.push(current);
    result.state.roundEndsAt = null;
    const isFinalRound = current === 6;
    result.state.feed.unshift(
      `Round ${current} ledger: ${result.ledger.rawGdsPoints} raw GDS points; ${result.ledger.collapses.length} collapses.`,
    );
    const [updated] = await tx
      .update(gameRoomsTable)
      .set({
        state: result.state,
        currentRound: isFinalRound ? current : current + 1,
        status: isFinalRound ? "ended" : "paused",
        updatedAt: new Date(),
      })
      .where(eq(gameRoomsTable.id, roomId))
      .returning();
    return updated;
  });
}

router.get("/public/rooms/:roomCode", async (req, res): Promise<void> => {
  const parsed = GetPublicRoomParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  try {
    const [room] = await db
      .select()
      .from(gameRoomsTable)
      .where(eq(gameRoomsTable.code, parsed.data.roomCode))
      .limit(1);
    if (!room) {
      res.status(404).json({ error: "Room not found." });
      return;
    }
    const submissionRows = await db
      .select({ teamId: gameSubmissionsTable.teamId })
      .from(gameSubmissionsTable)
      .where(
        and(
          eq(gameSubmissionsTable.roomId, room.id),
          eq(gameSubmissionsTable.round, room.currentRound),
          eq(gameSubmissionsTable.phase, "decision"),
          eq(gameSubmissionsTable.submitted, true),
        ),
      );
    const submittedTeams = new Set(submissionRows.map((row) => row.teamId));
    const response = GetPublicRoomResponse.parse({
      room: roomSummary(room),
      teams: room.state.teams.map((team) => ({
        ...team,
        gc: null,
        submitted: submittedTeams.has(team.id),
      })),
      branches: room.state.branches,
      edges: ALL_EDGES,
      feed: room.state.feed.slice(0, 20),
    });
    res.json(response);
  } catch (error) {
    req.log.error({ error }, "Public projector query failed");
    fail(res, error);
  }
});

router.use(requireSignedIn);

router.post("/rooms", async (req, res): Promise<void> => {
  const userId = requireUser(req, res);
  if (!userId) return;
  const input = CreateRoomBody.safeParse(req.body);
  if (!input.success) {
    res.status(400).json({ error: input.error.message });
    return;
  }
  try {
    if (!(input.data.difficulty in DIFFICULTIES)) throw new RouteError("Choose a listed difficulty.");
    const room = await db.transaction(async (tx) => {
      await tx
        .insert(gameTeacherClaimsTable)
        .values({ id: 1, userId })
        .onConflictDoNothing();
      const [claim] = await tx
        .select()
        .from(gameTeacherClaimsTable)
        .where(eq(gameTeacherClaimsTable.id, 1))
        .limit(1);
      if (claim?.userId !== userId) {
        throw new RouteError("Teacher access is already assigned to another account.", 403);
      }
      const code = randomBytes(4).toString("hex").toUpperCase();
      const [created] = await tx
        .insert(gameRoomsTable)
        .values({
          id: randomUUID(),
          code,
          title: input.data.title,
          difficulty: input.data.difficulty,
          ownerUserId: userId,
          state: newGameState(input.data.difficulty as Difficulty),
        })
        .returning();
      return created;
    });
    const response = CreateRoomResponse.parse(roomSummary(room));
    res.status(201).json(response);
  } catch (error) {
    req.log.error({ error }, "Room creation failed");
    fail(res, error);
  }
});

router.get("/rooms/:roomId/workspace", async (req, res): Promise<void> => {
  const userId = requireUser(req, res);
  if (!userId) return;
  const parsed = GetRoomWorkspaceParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  try {
    res.json(await workspaceFor(parsed.data.roomId, userId));
  } catch (error) {
    req.log.error({ error }, "Room workspace query failed");
    fail(res, error);
  }
});

router.post("/rooms/:roomId/credentials", async (req, res): Promise<void> => {
  const userId = requireUser(req, res);
  if (!userId) return;
  const params = IssueJoinCredentialsParams.safeParse(req.params);
  const input = IssueJoinCredentialsBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!input.success) {
    res.status(400).json({ error: input.error.message });
    return;
  }
  try {
    if (input.data.count !== 11) throw new RouteError("This room requires exactly eleven individual credentials.");
    const credentials = await db.transaction(async (tx) => {
      const [room] = await tx
        .select()
        .from(gameRoomsTable)
        .where(eq(gameRoomsTable.id, params.data.roomId))
        .limit(1)
        .for("update");
      if (!room) throw new RouteError("Room not found.", 404);
      if (room.ownerUserId !== userId) throw new RouteError("Only this room's teacher can issue credentials.", 403);
      const members = await tx
        .select({ teamId: gameMembersTable.teamId, seat: gameMembersTable.seat })
        .from(gameMembersTable)
        .where(eq(gameMembersTable.roomId, room.id));
      const occupied = new Set(members.map((member) => `${member.teamId}:${member.seat}`));
      await tx
        .delete(gameCredentialsTable)
        .where(and(eq(gameCredentialsTable.roomId, room.id), isNull(gameCredentialsTable.usedBy)));
      const batch: Array<{ teamId: string; seat: number; credential: string }> = [];
      for (let teamIndex = 0; teamIndex < TEAMS.length; teamIndex++) {
        const team = TEAMS[teamIndex];
        const seats = teamIndex < 5 ? [1, 2] : [1];
        for (const seat of seats) {
          if (occupied.has(`${team.id}:${seat}`)) continue;
          const credential = randomBytes(24).toString("base64url");
          batch.push({ teamId: team.id, seat, credential });
        }
      }
      if (batch.length) {
        await tx.insert(gameCredentialsTable).values(
          batch.map((item) => ({
            roomId: room.id,
            teamId: item.teamId,
            seat: item.seat,
            tokenHash: tokenHash(item.credential),
          })),
        );
      }
      return batch;
    });
    res.status(201).json(IssueJoinCredentialsResponse.parse({ credentials }));
  } catch (error) {
    req.log.error({ error }, "Credential issuance failed");
    fail(res, error);
  }
});

router.post("/rooms/join", async (req, res): Promise<void> => {
  const userId = requireUser(req, res);
  if (!userId) return;
  const input = JoinRoomBody.safeParse(req.body);
  if (!input.success) {
    res.status(400).json({ error: input.error.message });
    return;
  }
  let roomId: string | null = null;
  try {
    await db.transaction(async (tx) => {
      const [room] = await tx
        .select()
        .from(gameRoomsTable)
        .where(eq(gameRoomsTable.code, input.data.roomCode.toUpperCase()))
        .limit(1)
        .for("update");
      if (!room) {
        throw new RouteError("Room code or credential is invalid.", 400);
      }
      roomId = room.id;
      const [existing] = await tx
        .select()
        .from(gameMembersTable)
        .where(and(eq(gameMembersTable.roomId, room.id), eq(gameMembersTable.userId, userId)))
        .limit(1);
      if (existing) return;
      const [credential] = await tx
        .select()
        .from(gameCredentialsTable)
        .where(
          and(
            eq(gameCredentialsTable.roomId, room.id),
            eq(gameCredentialsTable.tokenHash, tokenHash(input.data.credential)),
            isNull(gameCredentialsTable.usedBy),
          ),
        )
        .limit(1)
        .for("update");
      if (!credential || !teamIds.includes(credential.teamId)) {
        throw new RouteError("Room code or credential is invalid.", 400);
      }
      await tx
        .update(gameCredentialsTable)
        .set({ usedBy: userId })
        .where(and(eq(gameCredentialsTable.id, credential.id), isNull(gameCredentialsTable.usedBy)));
      await tx.insert(gameMembersTable).values({
        roomId: room.id,
        userId,
        teamId: credential.teamId,
        seat: credential.seat,
      });
      const state = structuredClone(room.state);
      const team = state.teams.find((item) => item.id === credential.teamId);
      if (!team) throw new RouteError("Credential team is invalid.", 400);
      team.members += 1;
      state.feed.unshift(`${team.name} team has a new member.`);
      await tx
        .update(gameRoomsTable)
        .set({ state, updatedAt: new Date() })
        .where(eq(gameRoomsTable.id, room.id));
    });
    if (!roomId) throw new RouteError("Room code or credential is invalid.", 400);
    res.json(JoinRoomResponse.parse(await workspaceFor(roomId, userId)));
  } catch (error) {
    req.log.error({ error }, "Room join failed");
    fail(res, error);
  }
});

router.post("/rooms/:roomId/control", async (req, res): Promise<void> => {
  const userId = requireUser(req, res);
  if (!userId) return;
  const params = ControlRoomParams.safeParse(req.params);
  const input = ControlRoomBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!input.success) {
    res.status(400).json({ error: input.error.message });
    return;
  }
  try {
    const { room } = await roomAccess(params.data.roomId, userId);
    if (room.ownerUserId !== userId) throw new RouteError("Only this room's teacher can control it.", 403);
    if (input.data.action === "resolve") {
      const resolved = await resolveCurrentRound(room.id, userId);
      res.json(ControlRoomResponse.parse(roomSummary(resolved)));
      return;
    }
    const [updated] = await db.transaction(async (tx) => {
      const [locked] = await tx
        .select()
        .from(gameRoomsTable)
        .where(eq(gameRoomsTable.id, room.id))
        .limit(1)
        .for("update");
      if (!locked) throw new RouteError("Room not found.", 404);
      let status = locked.status;
      let state = structuredClone(locked.state);
      if (input.data.action === "start") {
        if (locked.status !== "lobby" && locked.status !== "paused") {
          throw new RouteError("Only a lobby or paused room can start.", 409);
        }
        if (locked.currentRound > 6) throw new RouteError("All rounds are complete.", 409);
        state = beginRound(state, locked.difficulty as Difficulty, locked.currentRound);
        const minutes = DIFFICULTIES[locked.difficulty as Difficulty].minutes;
        state.roundEndsAt = new Date(Date.now() + minutes * 60_000).toISOString();
        state.feed.unshift(`Round ${locked.currentRound} opened.`);
        status = "active";
      } else if (input.data.action === "pause") {
        if (locked.status !== "active") throw new RouteError("Only an active room can be paused.", 409);
        state.roundEndsAt = null;
        state.feed.unshift(`Round ${locked.currentRound} paused by the teacher.`);
        status = "paused";
      } else if (input.data.action === "reopen") {
        if (locked.status !== "paused") throw new RouteError("Only a paused room can be reopened.", 409);
        const minutes = DIFFICULTIES[locked.difficulty as Difficulty].minutes;
        state.roundEndsAt = new Date(Date.now() + minutes * 60_000).toISOString();
        state.feed.unshift(`Round ${locked.currentRound} reopened by the teacher.`);
        status = "active";
      } else if (input.data.action === "end") {
        state.roundEndsAt = null;
        state.feed.unshift("Room ended by the teacher.");
        status = "ended";
      }
      return tx
        .update(gameRoomsTable)
        .set({ status, state, updatedAt: new Date() })
        .where(eq(gameRoomsTable.id, locked.id))
        .returning();
    });
    res.json(ControlRoomResponse.parse(roomSummary(updated)));
  } catch (error) {
    req.log.error({ error }, "Room control action failed");
    fail(res, error);
  }
});

router.post("/rooms/:roomId/submissions", async (req, res): Promise<void> => {
  const userId = requireUser(req, res);
  if (!userId) return;
  const params = SubmitTeamDecisionParams.safeParse(req.params);
  const input = SubmitTeamDecisionBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!input.success) {
    res.status(400).json({ error: input.error.message });
    return;
  }
  try {
    await db.transaction(async (tx) => {
      const [room] = await tx
        .select()
        .from(gameRoomsTable)
        .where(eq(gameRoomsTable.id, params.data.roomId))
        .limit(1)
        .for("update");
      if (!room) throw new RouteError("Room not found.", 404);
      if (room.status !== "active") throw new RouteError("Submissions are closed while the room is not active.", 409);
      const [member] = await tx
        .select()
        .from(gameMembersTable)
        .where(and(eq(gameMembersTable.roomId, room.id), eq(gameMembersTable.userId, userId)))
        .limit(1);
      if (!member) throw new RouteError("Only an assigned student team can submit decisions.", 403);
      const payload = input.data.payload as Record<string, unknown>;
      validateSubmissionPayload(input.data.phase, payload, member.teamId);
      const teamSize = room.state.teams.find((team) => team.id === member.teamId)?.members ?? 0;
      if (input.data.submitted && !canSubmitForRound(room.currentRound, teamSize, member.seat)) {
        throw new RouteError("Only this round's authorized submitter can finalize the team's decision.", 403);
      }
      if (input.data.phase === "decision") {
        const assistanceRows = await tx
          .select()
          .from(gameSubmissionsTable)
          .where(
            and(
              eq(gameSubmissionsTable.roomId, room.id),
              eq(gameSubmissionsTable.round, room.currentRound),
              eq(gameSubmissionsTable.phase, "assistance"),
            ),
          );
        if (assistanceRows.filter((row) => row.submitted).length !== 6) {
          throw new RouteError("All six teams must submit their assistance request before final decisions open.", 409);
        }
      }
      const [existing] = await tx
        .select()
        .from(gameSubmissionsTable)
        .where(
          and(
            eq(gameSubmissionsTable.roomId, room.id),
            eq(gameSubmissionsTable.teamId, member.teamId),
            eq(gameSubmissionsTable.round, room.currentRound),
            eq(gameSubmissionsTable.phase, input.data.phase),
          ),
        )
        .limit(1);
      if (existing?.submitted) {
        if (existing.idempotencyKey === input.data.idempotencyKey) return;
        throw new RouteError("This team phase is already finalized.", 409);
      }
      const duplicateKey = await tx
        .select({ id: gameSubmissionsTable.id })
        .from(gameSubmissionsTable)
        .where(
          and(
            eq(gameSubmissionsTable.roomId, room.id),
            eq(gameSubmissionsTable.idempotencyKey, input.data.idempotencyKey),
          ),
        )
        .limit(1);
      if (duplicateKey.length && existing?.id !== duplicateKey[0].id) {
        throw new RouteError("Idempotency key is already in use.", 409);
      }
      if (existing) {
        await tx
          .update(gameSubmissionsTable)
          .set({
            idempotencyKey: input.data.idempotencyKey,
            payload,
            submitted: input.data.submitted,
            submittedBy: userId,
          })
          .where(eq(gameSubmissionsTable.id, existing.id));
      } else {
        await tx.insert(gameSubmissionsTable).values({
          roomId: room.id,
          teamId: member.teamId,
          round: room.currentRound,
          phase: input.data.phase,
          idempotencyKey: input.data.idempotencyKey,
          payload,
          submitted: input.data.submitted,
          submittedBy: userId,
        });
      }
    });
    res.json(SubmitTeamDecisionResponse.parse(await workspaceFor(params.data.roomId, userId)));
  } catch (error) {
    req.log.error({ error }, "Team submission failed");
    fail(res, error);
  }
});

router.post("/rooms/:roomId/resolve", async (req, res): Promise<void> => {
  const userId = requireUser(req, res);
  if (!userId) return;
  const params = ResolveRoomRoundParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  try {
    await resolveCurrentRound(params.data.roomId, userId);
    res.json(ResolveRoomRoundResponse.parse(await workspaceFor(params.data.roomId, userId)));
  } catch (error) {
    req.log.error({ error }, "Round resolution failed");
    fail(res, error);
  }
});

router.post("/rooms/:roomId/checkpoints", async (req, res): Promise<void> => {
  const userId = requireUser(req, res);
  if (!userId) return;
  const params = CreateRoomCheckpointParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  try {
    const checkpoint = await db.transaction(async (tx) => {
      const [room] = await tx
        .select()
        .from(gameRoomsTable)
        .where(eq(gameRoomsTable.id, params.data.roomId))
        .limit(1)
        .for("update");
      if (!room) throw new RouteError("Room not found.", 404);
      if (room.ownerUserId !== userId) throw new RouteError("Only this room's teacher can create checkpoints.", 403);
      const submissions = await tx
        .select()
        .from(gameSubmissionsTable)
        .where(eq(gameSubmissionsTable.roomId, room.id));
      const [created] = await tx
        .insert(gameCheckpointsTable)
        .values({
          roomId: room.id,
          currentRound: room.currentRound,
          roomStatus: room.status,
          state: room.state,
          submissions: submissions.map((submission) => ({
            teamId: submission.teamId,
            round: submission.round,
            phase: submission.phase,
            idempotencyKey: submission.idempotencyKey,
            payload: submission.payload,
            submitted: submission.submitted,
            submittedBy: submission.submittedBy,
          })),
          createdBy: userId,
        })
        .returning();
      return created;
    });
    res.status(201).json(
      CreateRoomCheckpointResponse.parse({
        id: checkpoint.id,
        currentRound: checkpoint.currentRound,
        roomStatus: checkpoint.roomStatus,
        createdAt: checkpoint.createdAt.toISOString(),
      }),
    );
  } catch (error) {
    req.log.error({ error }, "Room checkpoint creation failed");
    fail(res, error);
  }
});

router.post("/rooms/:roomId/checkpoints/:checkpointId/restore", async (req, res): Promise<void> => {
  const userId = requireUser(req, res);
  if (!userId) return;
  const params = RestoreRoomCheckpointParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  try {
    await db.transaction(async (tx) => {
      const [room] = await tx
        .select()
        .from(gameRoomsTable)
        .where(eq(gameRoomsTable.id, params.data.roomId))
        .limit(1)
        .for("update");
      if (!room) throw new RouteError("Room not found.", 404);
      if (room.ownerUserId !== userId) throw new RouteError("Only this room's teacher can restore checkpoints.", 403);
      const [checkpoint] = await tx
        .select()
        .from(gameCheckpointsTable)
        .where(
          and(
            eq(gameCheckpointsTable.id, params.data.checkpointId),
            eq(gameCheckpointsTable.roomId, room.id),
          ),
        )
        .limit(1);
      if (!checkpoint) throw new RouteError("Checkpoint not found for this room.", 404);
      await tx
        .delete(gameSubmissionsTable)
        .where(eq(gameSubmissionsTable.roomId, room.id));
      if (checkpoint.submissions.length) {
        await tx.insert(gameSubmissionsTable).values(
          checkpoint.submissions.map((submission) => ({
            roomId: room.id,
            ...submission,
          })),
        );
      }
      const state = structuredClone(checkpoint.state);
      state.roundEndsAt = null;
      state.feed.unshift(`Teacher restored checkpoint ${checkpoint.id}; the room is paused.`);
      await tx
        .update(gameRoomsTable)
        .set({
          state,
          currentRound: checkpoint.currentRound,
          status: "paused",
          updatedAt: new Date(),
        })
        .where(eq(gameRoomsTable.id, room.id));
    });
    res.json(
      RestoreRoomCheckpointResponse.parse(await workspaceFor(params.data.roomId, userId)),
    );
  } catch (error) {
    req.log.error({ error }, "Room checkpoint restore failed");
    fail(res, error);
  }
});

export default router;
