// Privileged-account password policy in the portal.
//
// Mirrored from backend-logic/moderationArch/shared/contracts.js
// (PASSWORD_POLICY, validatePasswordPolicy), messages included. The server
// enforces it; the portal checks first so a weak password is refused before
// the operator spends a step-up on it, not after.

export const PASSWORD_POLICY = Object.freeze({
  minLength: 16,
  requireUppercase: true,
  requireLowercase: true,
  requireNumbers: true,
  requireSymbols: true,
});

export const PASSWORD_POLICY_HINT =
  `At least ${PASSWORD_POLICY.minLength} characters, with an uppercase letter, a lowercase letter, a number and a symbol.`;

export function passwordPolicyErrors(password) {
  const errors = [];
  if (!password || password.length < PASSWORD_POLICY.minLength) {
    errors.push(`Password must be at least ${PASSWORD_POLICY.minLength} characters`);
  }
  if (PASSWORD_POLICY.requireUppercase && !/[A-Z]/.test(password)) {
    errors.push("Password must contain an uppercase letter");
  }
  if (PASSWORD_POLICY.requireLowercase && !/[a-z]/.test(password)) {
    errors.push("Password must contain a lowercase letter");
  }
  if (PASSWORD_POLICY.requireNumbers && !/[0-9]/.test(password)) {
    errors.push("Password must contain a number");
  }
  if (PASSWORD_POLICY.requireSymbols && !/[^A-Za-z0-9]/.test(password)) {
    errors.push("Password must contain a symbol");
  }
  return errors;
}
