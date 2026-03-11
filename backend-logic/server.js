import express from "express";
import dotenv from "dotenv";
dotenv.config();

import cors from "cors";
import session from "express-session";
import attachRoutes from "./routes.js";
import sessionTimeout from "./middlewares/sessionTimeout.js";
import passport from "passport";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

console.log("SS:", process.env.SESSION_SECRET);
const PORT = Number(process.env.PORT) || 5000;
const SESSION_SECRET = process.env.SESSION_SECRET || "fallback_secret";

app.use((req, res, next) => {
  console.log("➡️ Incoming:", req.method, req.path);
  next();
});

app.set("trust proxy", 1);

const allowedOrigins = [
  "http://localhost:5173",
  process.env.FRONTEND_URL,
].filter(Boolean);

console.log("Allowed origins:", allowedOrigins);

app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, true);

    if (allowedOrigins.includes(origin)) {
      return cb(null, true);
    }

    return cb(null, false);
  },
  credentials: true
}));

app.use(express.json({
  verify: (req, _res, buf) => {
    // Preserve raw body for webhook signature verification (LiveKit)
    if (req.url && req.url.includes("/calls/webhook")) {
      req.rawBody = buf.toString();
    }
  },
}));

app.use("/uploads", express.static(path.join(__dirname, "uploads")));

app.use(
  session({
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: true,
      sameSite: "none",
      maxAge: 1000 * 60 * 60 * 24,
    },
  })
);

app.use(passport.initialize());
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
