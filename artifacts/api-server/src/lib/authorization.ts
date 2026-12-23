export function canAccessRoom(
  ownerUserId: string,
  userId: string,
  hasRoomMembership: boolean,
): boolean {
  return ownerUserId === userId || hasRoomMembership;
}

export function authorizedSeat(round: number, teamSize: number): number {
  if (!Number.isInteger(round) || round < 0 || teamSize < 1) return 0;
  return (round % teamSize) + 1;
}

export function canSubmitForRound(
  round: number,
  teamSize: number,
  seat: number,
): boolean {
  return seat === authorizedSeat(round, teamSize);
}
