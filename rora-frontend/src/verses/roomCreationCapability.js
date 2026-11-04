// Server hints only restrict the existing owner gate; they never grant a role.
// An explicit denial in either current projection wins over an older allowance.
export function roomCreationAllowed(verseCapabilities, recipeCapabilities) {
  const values = [verseCapabilities?.canCreateRooms, recipeCapabilities?.canCreateRooms];
  return !values.includes(false) && values.includes(true);
}
