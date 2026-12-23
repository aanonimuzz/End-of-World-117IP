import { getAuth } from "@clerk/express";
import type { Request, Response, NextFunction } from "express";

export function userIdFromRequest(req: Request): string | null {
  return getAuth(req).userId ?? null;
}

export function requireSignedIn(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (!userIdFromRequest(req)) {
    res.status(401).json({ error: "Sign in is required." });
    return;
  }
  next();
}
