// The `return` query of the screen on top, kept here so any back button can send the person back where they came from.
// Set by ReturnPathSync from the root layout; read by goBackOr.
let activeReturnPath: string | null = null;

export function setActiveReturnPath(path: string | null) {
  activeReturnPath = path;
}

export function getActiveReturnPath(): string | null {
  return activeReturnPath;
}
