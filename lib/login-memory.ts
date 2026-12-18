export function loadSavedId(kind: "student" | "staff") {
  try {
    return localStorage.getItem("hongik-saved-id:" + kind) ?? "";
  } catch {
    return "";
  }
}

export function saveLoginId(kind: "student" | "staff", id: string, enabled: boolean) {
  try {
    const key = "hongik-saved-id:" + kind;
    if (enabled) localStorage.setItem(key, id);
    else localStorage.removeItem(key);
  } catch {
    // Browser storage may be unavailable.
  }
}
