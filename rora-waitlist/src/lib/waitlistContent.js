// The waitlist serves two cases: new sign-ups are paused for a while, or Rora isn't open in the visitor's country yet
// (the landing's "Not in one of these countries yet?" line links here). Every line holds in both, and promises
// nothing the Privacy Policy doesn't cover (it covers the waitlist).
export const WAITLIST_CONTENT = {
  headline: "Can’t join Rora yet?",
  subheadline:
    "New sign-ups may be paused for a while, or Rora may not be open in your country yet. Leave your email and we’ll let you know when you can join.",
  supportLine: "Already have an account? You can still sign in and use Rora as usual.",
  signInLabel: "Sign in",
  signInUrl: "https://rorasocial.com/login",
  heroNote: "Rora is a social app made of Verses: communities that each look and work their own way.",
  cardTitle: "Get a heads-up",
  cardSubcopy: "Leave your email. The rest is optional.",
  buttonLabel: "Join the waitlist",
  privacyLine: "Rora is for people aged 16 and over. How we handle what you send here is in the",
  privacyLabel: "Privacy Policy",
  privacyUrl: "https://rorasocial.com/privacy",
  successTitle: "You’re on the list.",
  successBody: "We’ll let you know when you can join. Thank you :)",
  successInstagramLine: "Follow the journey on Instagram.",
};

export const WAITLIST_INSTAGRAM_URL = String(
  import.meta.env.VITE_WAITLIST_INSTAGRAM_URL || ""
).trim();
