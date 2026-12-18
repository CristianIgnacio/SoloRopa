import {scrapeFreshBrand, scrapeMoreamor, scrapeRudeboys, scrapeSubcomplot, scrapeBelowApparel, scrapeBvnggvng, scrapeMDF, scrapeTreinoficial, scrapeWhatup, scrapeNubeBrand, scrapeJoiaMarket, scrapeStodak, scrapeHardfly, scrapeAll, getLastScrapeStats} from "../controllers/scrapeController"
import express from "express"
import { authenticate, authorizeRole } from "../middleware/authMiddleware"

const router = express.Router()

const adminOnly = [authenticate, authorizeRole(["admin"])]

router.get("/freshbrand", ...adminOnly, scrapeFreshBrand)
router.get("/moreamor", ...adminOnly, scrapeMoreamor)
router.get("/rudeboys", ...adminOnly, scrapeRudeboys)
router.get("/subcomplot", ...adminOnly, scrapeSubcomplot)
router.get("/belowapparel", ...adminOnly, scrapeBelowApparel)
router.get("/bvnggvng", ...adminOnly, scrapeBvnggvng)
router.get("/mdf", ...adminOnly, scrapeMDF)
router.get("/treinoficial", ...adminOnly, scrapeTreinoficial)
router.get("/whatup", ...adminOnly, scrapeWhatup)
router.get("/nubebrand", ...adminOnly, scrapeNubeBrand)
router.get("/joiamarket", ...adminOnly, scrapeJoiaMarket)
router.get("/stodak", ...adminOnly, scrapeStodak)
router.get("/hardfly", ...adminOnly, scrapeHardfly)
router.post("/all", ...adminOnly, scrapeAll)
router.get("/stats", ...adminOnly, getLastScrapeStats)

export default router
