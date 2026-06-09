import { Router, type IRouter } from "express";
import healthRouter from "./health";
import snapbackRouter from "./snapback";
import authRouter from "./auth";
import webhookRouter from "./webhook";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(webhookRouter);
router.use(snapbackRouter);

export default router;
