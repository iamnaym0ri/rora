// Only a dedicated handle owns vertical dismissal. Lists, selection and
// horizontal controls never participate, even at their scroll boundary.
export function sheetRelease({ distance, velocity = 0, direction = "down" }) {
  const sign = direction === "up" ? -1 : 1;
  const travel = distance * sign;
  const speed = velocity * sign;
  return speed >= -0.2 && (travel > 72 || (travel > 24 && speed > 0.45));
}
