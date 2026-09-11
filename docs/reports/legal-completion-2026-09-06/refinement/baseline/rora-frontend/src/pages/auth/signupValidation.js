export function passwordConfirmationError(password, confirmation) {
  return !confirmation ? "Confirm password." : confirmation !== password ? "Passwords don't match." : "";
}

export function accountFieldErrors(email, password, confirmation) {
  return {
    email: !email ? "Enter your email." : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ? "Enter a valid email." : "",
    password: !password ? "Enter a password." : password.length < 8 ? "Use 8+ characters." : password.length > 128 ? "Use 128 characters or fewer." : "",
    confirm: passwordConfirmationError(password, confirmation),
    form: "",
  };
}
