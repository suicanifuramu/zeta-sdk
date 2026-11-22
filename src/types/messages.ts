/** One rendered piece of a message (text, info box, ...). */
export interface ContentItem {
  type?: string;
  position?: string;
  speakerName?: string;
  text?: string;
  scenes?: unknown[];
  characters?: InfoBoxCharacter[];
}

export interface InfoBoxItem {
  label: string;
  value: string;
}

export interface InfoBoxCharacter {
  name: string;
  items: InfoBoxItem[];
}

export interface InfoBoxContent {
  type: "INFO_BOX";
  scenes: unknown[];
  characters: InfoBoxCharacter[];
}

export interface CyoaChoice {
  title?: string | null;
  text: string;
}

export interface CyoaPayload {
  choices?: CyoaChoice[] | null;
}

export interface Candidate {
  id: string;
  text: string;
  isFinalized?: boolean;
  contents?: ContentItem[];
  content?: string;
}

export interface Message {
  id: string;
  roomId: string;
  senderId: string;
  text: string;
  createdAt?: string;
  candidates?: Candidate[];
  contents?: ContentItem[];
  /**
   * Per-message Choose-Your-Own-Adventure choices attached to the BOT message.
   * `title` is usually empty/null; `text` is sent back as the user's message.
   */
  cyoa?: CyoaPayload | null;
}

/** Client-normalized message (the server sends `Message` plus extra fields). */
export interface RuntimeMessage extends Message {
  contents?: ContentItem[];
  candidateId?: string;
  isIntro?: boolean;
  sender?: { type: string };
}

export interface ApiMessagesResponse {
  messages?: RuntimeMessage[];
}

export interface CandidatesResponse {
  candidates?: Candidate[];
}

export interface SelectCandidateResponse {
  success: boolean;
  message?: Message;
}

export interface EditMessageResponse {
  success: boolean;
  message?: Message;
}

export interface DeleteMessagesResponse {
  success: boolean;
  deletedCount?: number;
}
