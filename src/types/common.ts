/**
 * Generic list envelope. Wire field names are kept exactly; the index signature
 * allows server-specific cursor fields.
 */
export interface ApiListResponse<T> {
  cursor?: string | null;
  nextCursor?: string | null;
  [key: string]:
    | T[]
    | string
    | number
    | null
    | undefined
    | unknown;
}
