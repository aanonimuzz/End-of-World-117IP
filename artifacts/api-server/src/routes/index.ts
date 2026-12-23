import { Router, type IRouter } from "express";
import healthRouter from "./health";
import roomsRouter from "./rooms";
import referenceRouter from "./reference";
import sandboxRouter from "./sandbox";

const router: IRouter = Router();

router.use(healthRouter);
router.use(referenceRouter);
router.use(sandboxRouter);
router.use(roomsRouter);

export default router;
