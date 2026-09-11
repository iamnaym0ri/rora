import { saveBirthDateIfMissing } from "../models/authOnboardingModel.js";
import { validateBirthDate } from "../contracts/birthdayPolicy.js";
import { logger } from "../../shared/logger.js";

export async function completeBirthday(req, res) {
  const userId = Number(req.user?.id);
  if (!Number.isInteger(userId) || userId <= 0 || userId !== Number(req.session?.user?.id)) {
    return res.status(401).json({ code: "unauthorized", message: "Please log in again." });
  }
  const birthday = validateBirthDate(req.body?.birthDate);
  if (!birthday.valid) return res.status(400).json({ code: birthday.code, message: birthday.message });

  try {
    // Conditional update makes completion idempotent without allowing changes
    // to an existing birthday, even if two tabs submit different dates.
    const saved = await saveBirthDateIfMissing(userId, birthday.value);
    if (!saved) return res.status(404).json({ code: "session_user_missing", message: "Your account could not be found." });
    req.session.user.birthdayRequired = false;
    req.user.birthdayRequired = false;
    await new Promise((resolve, reject) => req.session.save(error => error ? reject(error) : resolve()));
    return res.status(200).json({ birthdayRequired: false });
  } catch (error) {
    // Database errors can include submitted values. Do not log the birthday.
    logger.error({ code: error?.code, userId, context: "completeBirthday" }, "Birthday completion failed");
    return res.status(503).json({ code: "birthday_save_unavailable", message: "We couldn't save your birthday. Please try again." });
  }
}
