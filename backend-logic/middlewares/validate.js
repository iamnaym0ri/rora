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

export function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      }));
      return res.status(400).json({
        code: "validation_error",
        message: "Invalid request body",
        details,
      });
    }
    req.body = result.data;
    next();
  };
}
