import dotenv from "dotenv";
dotenv.config();

import { logger } from "../shared/logger.js";
import { findUserByIdentifier } from "../roraArch/models/identityModel.js";
import { resolveEmail } from "../roraArch/contracts/protectedFields.js";
import { grantBackerBadge } from "../roraArch/models/authOnboardingModel.js";
import {
  KICKSTARTER_BACKER_BADGE_SOURCE,
  KICKSTARTER_BACKER_BADGE_TIER,
  buildKickstarterBackerBadgeGrantValues,
} from "../roraArch/contracts/backerBadge.js";

function readFlag(name) {
  const prefix = `--${name}=`;
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length).trim() : "";
}

function hasFlag(name) {
  return process.argv.includes(`--${name}`);
}

function buildGrantValues(existingUser) {
  const defaults = buildKickstarterBackerBadgeGrantValues(new Date().toISOString());
  return {
    is_backer: true,
    backer_badge_tier: existingUser?.backer_badge_tier || defaults.backer_badge_tier || KICKSTARTER_BACKER_BADGE_TIER,
    backer_badge_granted_at: existingUser?.backer_badge_granted_at || defaults.backer_badge_granted_at,
    backer_badge_source: existingUser?.backer_badge_source || defaults.backer_badge_source || KICKSTARTER_BACKER_BADGE_SOURCE,
  };
}

async function main() {
  const identifier = readFlag("identifier");
  const dryRun = hasFlag("dry-run") || readFlag("dryRun") === "1";

  if (!identifier) {
    logger.error(
      { context: "grantBackerBadge.usage" },
      "Missing --identifier. Use a user id, username, or email."
    );
    process.exit(1);
  }

  const user = await findUserByIdentifier(identifier);
  if (!user) {
    logger.error(
      { context: "grantBackerBadge.missingUser", identifier },
      "No matching Rora user found for the provided identifier."
    );
    process.exit(1);
  }

  const grantValues = buildGrantValues(user);
  const summary = {
    id: user.id,
    username: user.username,
    email: resolveEmail({ row: user }),
    alreadyBacker: user.is_backer === true,
    grantValues,
    dryRun,
  };

  if (dryRun) {
    logger.info(
      { context: "grantBackerBadge.preview", ...summary },
      "Backer badge grant preview ready."
    );
    return;
  }

  const updatedUser = await grantBackerBadge(user.id, grantValues);
  logger.info(
    {
      context: "grantBackerBadge.success",
      id: updatedUser.id,
      username: updatedUser.username,
      isBacker: updatedUser.is_backer === true,
      backerBadgeTier: updatedUser.backer_badge_tier,
      backerBadgeGrantedAt: updatedUser.backer_badge_granted_at,
      backerBadgeSource: updatedUser.backer_badge_source,
    },
    "Backer badge granted successfully."
  );
}

main().catch((error) => {
  logger.error(
    { err: error, context: "grantBackerBadge" },
    "Backer badge grant failed."
  );
  process.exit(1);
});
