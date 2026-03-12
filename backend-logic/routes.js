import shellController from "./roraShell/shellController.js";
import mainController from "./roraArch/mainController.js";
import verseController from "./verseArch/verseController.js";

export default function attachRoutes(app) {
  const isProduction = String(process.env.NODE_ENV || "").trim().toLowerCase() === "production";
  // Legacy compatibility — keep /shell only in non-production environments.
  if (!isProduction) {
    app.use("/shell", shellController);
  }

  // Main V2 domain controller — new architecture path
  app.use("/rora/main", mainController);

  // Verse backend remains isolated
  app.use("/verses", verseController);
}
