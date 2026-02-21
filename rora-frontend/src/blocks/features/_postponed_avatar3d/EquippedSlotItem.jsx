import WearableGlbItem from "./WearableGlbItem.jsx";

export default function EquippedSlotItem({ baseVrm, item }) {
  if (!baseVrm || !item) return null;
  return <WearableGlbItem baseVrm={baseVrm} item={item} />;
}
