import { Router, type IRouter } from "express";
import decisionAnalysisRouter from "./decision-analysis";
import healthRouter from "./health";

const router: IRouter = Router();

router.use(healthRouter);
router.use(decisionAnalysisRouter);

export default router;
