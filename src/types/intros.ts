export interface TextIntroMessage {
  type?: "text";
  senderId: string | null;
  content: string;
  position?: string | null;
}

export interface ImageIntroMessage {
  type: "image";
  id: string;
  url: string;
  caption?: string | null;
  aspectRatio?: number;
  fileName?: string | null;
}

export interface InfoBoxIntroMessage {
  type: "infoBox";
  infoBox?: {
    scenes?: Array<{ type?: string | null; value?: string | null }>;
    characters?: Array<{
      characterId?: string | null;
      items?: Array<{ type?: string | null; value?: string | null }>;
    }>;
  };
}

export type IntroMessage =
  | TextIntroMessage
  | ImageIntroMessage
  | InfoBoxIntroMessage;

export interface IntroConversation {
  messages: IntroMessage[];
}

export interface IntroItem {
  conversation?: IntroConversation;
}
