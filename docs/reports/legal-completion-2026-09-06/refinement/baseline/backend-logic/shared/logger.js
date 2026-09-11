import pino from "pino";
import { minimizeLogFields, serializeError, serializeRequest, serializeResponse } from "./logPrivacy.js";

export const logger = pino({
  level: process.env.LOG_LEVEL || "info",
  base: { service: "rora-backend" },
  timestamp: pino.stdTimeFunctions.isoTime,
  serializers: { err: serializeError, req: serializeRequest, res: serializeResponse },
  hooks: {
    logMethod(args, method) {
      if (args[0] && typeof args[0] === "object") args[0] = minimizeLogFields(args[0]);
      return method.apply(this, args);
    },
  },
  transport:
    process.env.NODE_ENV !== "production"
      ? { target: "pino-pretty" }
      : undefined,
});
