import { Router, type IRouter } from "express";
import healthRouter from "./health";
import snapbackRouter from "./snapback";
import authRouter from "./auth";
import webhookRouter from "./webhook";
import adminRouter from "./admin";
import feedbackRouter from "./feedback";
import webinarRouter from "./webinar";
import discountOptionsRouter from "./discount-options";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(webhookRouter);
router.use(adminRouter);
router.use(feedbackRouter);
router.use(webinarRouter);
router.use(snapbackRouter);
router.use(discountOptionsRouter);

export default router;
