export interface TextIntroMessage {
  type?: "text";
  senderId: string | null;
  content: string;
  position?: string;
}

export interface ImageIntroMessage {
  type: "image";
  id: string;
  url: string;
  caption?: string;
  aspectRatio?: number;
  fileName?: string;
}

export interface InfoBoxIntroMessage {
  type: "infoBox";
  infoBox?: {
    scenes?: Array<{ type?: string; value?: string }>;
    characters?: Array<{
      characterId?: string;
      items?: Array<{ type?: string; value?: string }>;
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
