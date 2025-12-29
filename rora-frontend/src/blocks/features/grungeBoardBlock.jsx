export default function GrungeBoardBlock({ variant = "compact" }) {
  return (
    <div className={`grunge-board ${variant}`}>
      <h3>Grunge Board</h3>
      <p>Albums • Bands • Raw takes</p>
    </div>
  );
}
