import { Router } from "express";
import { SimulateSandboxBody, SimulateSandboxResponse } from "@workspace/api-zod";
import { simulateSandbox } from "../lib/sandboxBots";

const router = Router();

router.post("/sandbox/simulate", (req, res): void => {
  const input = SimulateSandboxBody.safeParse(req.body);
  if (!input.success) {
    res.status(400).json({ error: input.error.message });
    return;
  }
  const result = simulateSandbox(input.data.difficulty, input.data.round, input.data.seed);
  res.json(
    SimulateSandboxResponse.parse(result),
  );
});

export default router;
