/**
 * Encodes one dynamic path segment (`/` -> `%2F`, space -> `%20`), matching the
 * reference client's `encodeURIComponent` usage for ids.
 */
export function seg(value: string | number): string {
  return encodeURIComponent(String(value));
}

/**
 * Tagged template for request paths. Every interpolated value is treated as one
 * dynamic path segment and encoded with {@link seg}, so an id containing `/` or
 * a space cannot change the route.
 *
 * ```ts
 * path`/v1/rooms/${roomId}/messages`;
 * ```
 */
export function path(
  strings: TemplateStringsArray,
  ...values: Array<string | number>
): string {
  let result = strings[0] ?? "";
  for (let index = 0; index < values.length; index += 1) {
    result += seg(values[index] ?? "") + (strings[index + 1] ?? "");
  }
  return result;
}
