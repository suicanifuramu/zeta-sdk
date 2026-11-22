import type { UserChatProfilesResponse } from "./profiles.js";

export interface CoinBalanceResponse {
  balance: number;
  freeBalance?: number;
  paidBalance?: number;
}

export interface AutoPaymentSettingsResponse {
  enabled: boolean;
  threshold?: number;
  amount?: number;
}

export interface CreatorStatsResponse {
  followingCount: number;
  followerCount: number;
  plotCount: number;
  totalInteractions?: number;
}

export interface SubscriptionResponse {
  type: string;
  status: string;
  expiresAt?: string;
  autoRenew?: boolean;
}

export interface PromotionEligibilityResponse {
  eligible: boolean;
  reason?: string;
  promotionType?: string;
}

export interface ProConversionStatusResponse {
  status: string;
  progress?: number;
  requiredInteractions?: number;
}

export interface NotificationTimeResponse {
  latestUpdatedAt: string;
}

export interface PushSettingResponse {
  enabled: boolean;
  types?: string[];
}

export interface StoreProductsResponse {
  products?: Array<{
    id: string;
    name: string;
    price: number;
    currency: string;
    description?: string;
    imageUrl?: string;
  }>;
}

export interface MyProfileResponse {
  id: string;
  name: string;
  email?: string;
  nickname?: string;
  username?: string;
  profileImageUrl?: string | null;
  description?: string;
  gender: string;
  timeZone?: string;
  birthdate?: string;
  language?: string;
  isAnonymous?: boolean;
  marketingOptIn?: boolean;
  sexualContentsAllowed?: boolean;
  isUnlimited?: boolean;
  isAuthenticatedByAdditionalAuth?: boolean;
  isBackgroundEnabled?: boolean;
  isUserCharacterProfileImageEnabled?: boolean;
  createdAt?: string;
  tier?: {
    type: string;
    isTrial?: boolean;
    expiredAt?: string | null;
  };
}

/** Composite of `GET` calls; each failed call becomes `null`. */
export interface SessionOverview {
  coin: CoinBalanceResponse | null;
  creatorStats: CreatorStatsResponse | null;
  subscription: SubscriptionResponse | null;
  promotion: PromotionEligibilityResponse | null;
  notifications: NotificationTimeResponse | null;
  profiles: UserChatProfilesResponse | null;
}
