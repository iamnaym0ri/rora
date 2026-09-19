import roraLogo from "../../assets/RoraSM.png";

// The tour draws nothing of its own. Its one image is Rora's original logo —
// the same file, shown the same way, as the sign-in page (pages/auth/
// AuthShell.jsx): the lockup sits on its native black, cropped to a band.
// Every other step illustrates with the product itself, by lighting the real
// thing. Decorative here (the card's title names Rora), so aria-hidden.

function LogoArt() {
  return (
    <div className="rora-tour-logo" aria-hidden="true">
      <img src={roraLogo} alt="" draggable="false" />
    </div>
  );
}

const ART = {
  logo: LogoArt,
};

export default function TutorialArt({ name }) {
  const Art = ART[name];
  return Art ? <Art /> : null;
}
