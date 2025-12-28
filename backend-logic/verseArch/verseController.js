import express from "express";
import * as verseService from "./verseService.js"
import requireAuth from "../middlewares/requireAuth.js";

const router = express.Router();

//POST verse
router.post("/enter/:verseId", requireAuth, verseService.verse);

export default router;