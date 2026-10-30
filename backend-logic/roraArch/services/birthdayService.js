import { saveBirthDateIfMissing } from "../models/authOnboardingModel.js";
import { checkAccountBirthday, sendEligibilityError } from "./signupEligibilityService.js";
import { logger } from "../../shared/logger.js";

export async function completeBirthday(req, res) {
  const userId = Number(req.user?.id);
  if (!Number.isInteger(userId) || userId <= 0 || userId !== Number(req.session?.user?.id)) {
    return res.status(401).json({ code: "unauthorized", message: "Please log in again." });
  }
  let birthday;
  try { birthday = await checkAccountBirthday(req, req.body?.birthDate); }
  catch (error) { return sendEligibilityError(error, res); }

  try {
    // Conditional update makes completion idempotent without allowing changes
    // to an existing birthday, even if two tabs submit different dates.
    const saved = await saveBirthDateIfMissing(userId, birthday.value);
    if (!saved) return res.status(404).json({ code: "session_user_missing", message: "Your account could not be found." });
    // PS-AGE-API-902 (owner 16-5): a birthday can't be changed after it is
    // set; corrections go through support (the operator's review). A repeat of
    // a completion that already succeeded lands here too: birthdayRequired is
    // false either way.
    if (saved === "existing") {
      return res.status(409).json({ code: "birthday_locked", birthdayRequired: false, contact: "rora-contact@rorasocial.com",
        message: "Your birthday can't be changed. Contact rora-contact@rorasocial.com if it's wrong." });
    }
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
