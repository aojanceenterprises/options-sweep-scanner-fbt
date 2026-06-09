import { Router, type IRouter } from "express";
import healthRouter from "./health";
import snapbackRouter from "./snapback";
import authRouter from "./auth";
import webhookRouter from "./webhook";
import adminRouter from "./admin";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(webhookRouter);
router.use(adminRouter);
router.use(snapbackRouter);

export default router;
