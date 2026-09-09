const steps = ["Account", "Verify email", "Profile"];

export default function SignupProgress({ step, provider = "" }) {
  return (
    <div className="signup-progress">
      <p className="signup-step-label">{provider ? `${provider} connected · ` : ""}Step {step} of {steps.length}</p>
      <ol aria-label="Account setup progress">
        {steps.map((label, index) => (
          <li key={label} className={index + 1 <= step ? "is-current" : ""} aria-current={index + 1 === step ? "step" : undefined}>
            <span aria-hidden="true" /><span>{label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
