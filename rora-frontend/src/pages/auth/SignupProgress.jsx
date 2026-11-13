const emailSteps = ["Account", "Verify email", "Profile"];
// Release 2.2.17 (owner item 2): a provider sign-up has two steps. The provider covers the account (and its email),
// and the profile step asks for everything else, the birthday included when the server still needs it.
const providerSteps = ["Account", "Profile"];

export default function SignupProgress({ step, provider = "" }) {
  const steps = provider ? providerSteps : emailSteps;
  return (
    <div className="signup-progress">
      <p className="signup-step-label">{provider ? `${provider} connected · ` : ""}Step {step} of {steps.length}</p>
      <ol aria-label="Account setup progress" style={provider ? { gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` } : undefined}>
        {steps.map((label, index) => (
          <li key={label} className={index + 1 <= step ? "is-current" : ""} aria-current={index + 1 === step ? "step" : undefined}>
            <span aria-hidden="true" /><span>{label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
