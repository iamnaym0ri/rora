import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import session from "express-session";
import attachRoutes from "./routes.js";
import sessionTimeout from "./middlewares/sessionTimeout.js";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);


const app = express();

dotenv.config();
const PORT = Number(process.env.PORT) || 5000;
const SESSION_SECRET = process.env.SESSION_SECRET || "fallback_secret";

app.use(
  cors({
    origin: "http://localhost:5173",
    credentials: true,
  })
);
app.use(express.json());

app.use("/uploads", express.static(path.join(__dirname, "uploads")));

app.use(
  session({
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: false,
      maxAge: 1000 * 60 * 60 * 24,
    },
  })
);

app.use(sessionTimeout);

app.get("/", (req, res) => {
  res.send("✅ Backend is running clean");
});

try {
  attachRoutes(app);
  console.log("✅ Routes attached");
} catch (err) {
  console.error("❌ Failed to attach routes:", err);
}

process.on("unhandledRejection", (err) => {
  console.error("Unhandled Rejection:", err);
});
process.on("uncaughtException", (err) => {
  console.error("Uncaught Exception:", err);
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server listening at http://localhost:${PORT}`);
});
