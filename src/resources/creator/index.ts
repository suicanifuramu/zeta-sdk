import type { HttpClient } from "../../core/http.js";
import { Resource } from "../base.js";
import { CreatorExampleChatResource } from "./example-chat.js";
import { CreatorImagesResource } from "./images.js";
import { CreatorLorebooksResource } from "./lorebooks.js";
import { CreatorPlotsResource } from "./plots.js";
import { CreatorPluginsResource } from "./plugins.js";
import { CreatorProfileImagesResource } from "./profile-images.js";

/** Aggregates every creator sub-resource. */
export class CreatorResource extends Resource {
  readonly plots: CreatorPlotsResource;
  readonly profileImages: CreatorProfileImagesResource;
  readonly images: CreatorImagesResource;
  readonly exampleChat: CreatorExampleChatResource;
  readonly lorebooks: CreatorLorebooksResource;
  readonly plugins: CreatorPluginsResource;

  constructor(http: HttpClient) {
    super(http);
    this.plots = new CreatorPlotsResource(http);
    this.profileImages = new CreatorProfileImagesResource(http);
    this.images = new CreatorImagesResource(http);
    this.exampleChat = new CreatorExampleChatResource(http);
    this.lorebooks = new CreatorLorebooksResource(http);
    this.plugins = new CreatorPluginsResource(http);
  }
}
