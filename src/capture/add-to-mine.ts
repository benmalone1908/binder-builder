const ADD_TO_MINE_KEY = "bindered.captureAddToMine";

// Storage can be blocked or throw; the choice is only a convenience, so a failure means "off".
export function readAddToMine(): boolean {
  try {
    return localStorage.getItem(ADD_TO_MINE_KEY) === "true";
  } catch {
    return false;
  }
}

export function rememberAddToMine(value: boolean) {
  try {
    localStorage.setItem(ADD_TO_MINE_KEY, String(value));
  } catch {
    // Not remembering the choice is harmless.
  }
}
