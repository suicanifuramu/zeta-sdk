import type { HttpClient } from "../core/http.js";

/** Shared base for every API resource. */
export abstract class Resource {
  constructor(protected readonly http: HttpClient) {}
}
