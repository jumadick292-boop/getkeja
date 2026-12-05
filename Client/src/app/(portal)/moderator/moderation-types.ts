export type ModerationQueueItem = {
  listingId: string;
  title: string;
  description: string | null;
  status: string;
  rentAmount: number | null;
  pricingFrequency: string | null;
  createdAt: string;
  updatedAt: string;
  propertyId: string;
  propertyTitle: string;
  city: string | null;
  county: string | null;
  marketCategory: string | null;
  propertyTypeKey: string | null;
  listingIntent: string | null;
  intendedAudience: string | null;
  listingScope: string;
  advertisedAmount: number | null;
  advertisedCurrency: string | null;
};

export type ModerationReview = {
  id: string;
  listingId: string;
  reviewerId: string;
  decision: "approved" | "rejected";
  reason: string | null;
  createdAt: string;
};

export type PublicationIssue = {
  code: string;
  message: string;
};

export type ModerationListing = {
  id: string;
  propertyId: string;
  title: string;
  description: string | null;
  status: string;
  rentAmount: number | null;
  depositAmount: number;
  pricingFrequency?: string;
  availableFrom?: string | null;
  availableTo?: string | null;
  furnished: boolean;
  petPolicy: string | null;
  smokingAllowed: boolean;
  features?: Record<string, unknown> | null;
  amenities?: Record<string, unknown> | null;
  images?: unknown;
  floorPlanUrl?: string | null;
  virtualTourUrl?: string | null;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
};

export type ModerationProperty = {
  id: string;
  title: string;
  description: string | null;
  propertyType: string;
  status: string;
  address: string;
  city: string;
  county: string;
  country: string;
  listingIntent?: string;
  marketCategory?: string | null;
  propertyTypeKey?: string | null;
  intendedAudience?: string;
};

export type ModerationPricing = {
  id: string;
  subjectType: string;
  listingIntent: string;
  amount: number;
  currency: string;
  priceBasis: string;
  priceFrequency: string;
  negotiable: boolean;
  status: string;
};

export type ModerationDetail = {
  listing: ModerationListing;
  property: ModerationProperty | null;
  pricing: ModerationPricing[];
  history: ModerationReview[];
  publication: {
    ok: boolean;
    details: PublicationIssue[];
  };
};
