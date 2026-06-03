import { Router, type IRouter } from "express";
import healthRouter from "./health";
import snapbackRouter from "./snapback";

const router: IRouter = Router();

router.use(healthRouter);
router.use(snapbackRouter);

export default router;
