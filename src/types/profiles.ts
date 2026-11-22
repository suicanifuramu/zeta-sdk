export interface UserChatProfile {
  id: string;
  name: string;
  description?: string;
  isDefault?: boolean;
  profileImageUrl?: string;
  selected?: boolean;
}

export interface PlotChatProfile {
  id: string;
  plotId: string;
  name: string;
  imageUrl?: string;
  summary?: string;
  description?: string;
  isUsingDefaultName?: boolean;
}

export interface UserChatProfilesResponse {
  userChatProfiles?: UserChatProfile[];
  profiles?: UserChatProfile[];
  cursor?: string;
  nextCursor?: string;
}

export interface MyPlotChatProfileResponse {
  id: string;
  userId: string;
  roomId: string;
  plotChatProfileId?: string;
  name: string;
  imageUrl?: string;
  summary?: string;
  description?: string;
  selected?: boolean;
}

export interface SelectedUserPersonaResponse {
  name: string;
  profileImageUrl?: string;
  description?: string;
}

export interface SelectedPersonaResponse {
  profile?: UserChatProfile;
}

export interface SelectProfileResponse {
  success: boolean;
  profile?: UserChatProfile;
}

export interface SelectPlotChatProfileResponse {
  success: boolean;
}

export interface AbuseCheckResponse {
  isAbusing: boolean;
  reason?: string;
}
