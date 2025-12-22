import shellController from "./roraShell/shellController.js";
import verseController from "./verseArch/verseController.js";

export default function attachRoutes(app){
    app.use("/shell", shellController);
    app.use("/verses", verseController);
}