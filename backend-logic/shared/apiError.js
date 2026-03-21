/**
 * Standardized API Error
 *
 * Throw ApiError from service/controller code for consistent error responses.
 * The global error handler in server.js catches these and formats the response.
 *
 * Usage:
 *   throw new ApiError("not_found", "Post not found", 404);
 *   throw new ApiError("validation_error", "Invalid input", 400, details);
 */

export class ApiError extends Error {
  /**
   * @param {string} code - Machine-readable error code
   * @param {string} message - Human-readable error message
   * @param {number} [status=500] - HTTP status code
   * @param {any} [details] - Optional validation details or context
   */
  constructor(code, message, status = 500, details = undefined) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }

  toJSON() {
    const obj = { code: this.code, message: this.message };
    if (this.details !== undefined) obj.details = this.details;
    return obj;
  }
}
