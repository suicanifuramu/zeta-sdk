/**
 * Mutable per-client state shared by the transport and the resources.
 *
 * Everything here is instance-scoped (the reference keeps the same values in
 * module globals + `localStorage`).
 */
export interface ClientState {
  /**
   * Gender stored from the account (`GET /v1/users/me`), uppercased
   * (`"MALE"` / `"FEMALE"`), or `""` when unknown.
   */
  gender: string;
}

export function createClientState(): ClientState {
  return { gender: "" };
}

/** Normalizes a gender like the reference `setGender` (`trim` + uppercase). */
export function normalizeGender(value: string | null | undefined): string {
  return typeof value === "string" ? value.trim().toUpperCase() : "";
}
