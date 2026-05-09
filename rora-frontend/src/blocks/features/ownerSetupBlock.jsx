// PHASE 11UX — Channel Hub: owner setup card. Visual scaffold for
// the recipe's first-run guidance (rename rooms, accept suggested
// channels, configure restrictions). Real wiring to the owner control
// room arrives in the next pass; the block itself is registered so the
// compiler can declare it on routes.
export default function OwnerSetupBlock({ ui }) {
  return (
    <div className="v-owner-setup">
      <div className="v-owner-setup-title">
        {ui?.title || "Set up your community"}
      </div>
      <div className="v-owner-setup-body">
        Welcome — this Verse was started from a Channel Hub recipe. You can
        rename rooms, add or remove channels, and adjust who can post. These
        controls live in your owner control room.
      </div>
    </div>
  );
}
