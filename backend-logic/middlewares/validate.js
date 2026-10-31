/**
 * Zod Validation Middleware
 *
 * Generic Express middleware that validates req.body against a Zod schema.
 * Returns 400 with structured errors on failure.
 *
 * Usage:
 *   import { validate } from "../middlewares/validate.js";
 *   import { mySchema } from "../roraArch/schemas/mySchema.js";
 *   router.post("/endpoint", requireAuth, validate(mySchema), handler);
 */

/**
 * The body exactly as the client sent it, before the schema replaced it with
 * its parsed form. PS-SAFE-API-011: a held write is kept as sent, so its
 * release runs this validation again exactly as the original request did.
 * A Symbol: no request can set it.
 */
export const RAW_BODY = Symbol.for("rora.validate.rawBody");

export function validate(schema) {
  return (req, res, next) => {
    let result;
    try {
      result = schema.safeParse(req.body);
    } catch (err) {
      return res.status(400).json({
        code: "validation_error",
        error: "Invalid request body",
        message: "Invalid request body",
      });
    }
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      }));
      return res.status(400).json({
        code: "validation_error",
        error: "Invalid request body",
        message: "Invalid request body",
        details,
      });
    }
    if (!(RAW_BODY in req)) req[RAW_BODY] = req.body;
    req.body = result.data;
    next();
  };
}
