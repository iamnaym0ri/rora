import express from "express";
import * as verseService from "./verseService.js"

const router = express.Router();

//POST verse
router.post("/verse", verseService.verse );

export default router;