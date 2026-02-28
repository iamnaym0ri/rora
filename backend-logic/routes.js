import shellController from "./roraShell/shellController.js";
import mainController from "./roraArch/mainController.js";
import verseController from "./verseArch/verseController.js";

export default function attachRoutes(app) {
  // Legacy compatibility — existing frontend calls /shell/*
  app.use("/shell", shellController);

  // Main V2 domain controller — new architecture path
  app.use("/rora/main", mainController);

  // Verse backend remains isolated
  app.use("/verses", verseController);
}
