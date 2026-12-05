// Moving & relocation operations domain types (Task 13.6).

export type MovingJobStatus =
  | 'confirmed'
  | 'awaiting_customer_details'
  | 'preparation'
  | 'ready_for_move'
  | 'heading_to_pickup'
  | 'arrived_at_pickup'
  | 'loading'
  | 'in_progress'
  | 'en_route_to_destination'
  | 'arrived_at_destination'
  | 'unloading'
  | 'awaiting_customer_confirmation'
  | 'completed'
  | 'cancelled'
  | 'failed';

export type MovingVehicleStatus = 'available' | 'on_job' | 'maintenance' | 'off_duty';

export type MovingDriverStatus = 'available' | 'on_job' | 'off_duty';

export type MovingDriverVerification = 'draft' | 'submitted' | 'approved' | 'rejected';

export type MovingDriverAccountStatus =
  | 'uninvited'
  | 'invited'
  | 'pending_activation'
  | 'active'
  | 'suspended'
  | 'revoked';

export type MovingDriverAvailability = 'available' | 'unavailable' | 'busy' | 'suspended';

export type MovingDriverDocumentStatus =
  | 'uploaded'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'replacement_uploaded'
  | 'deleted';

export interface MovingDriverDocument {
  id: string;
  movingDriverId: string;
  providerProfileId: string;
  documentType: string;
  storageKey: string;
  originalFileName: string | null;
  mimeType: string | null;
  byteSize: number;
  sha256: string | null;
  status: MovingDriverDocumentStatus;
  version: number;
  supersedesId: string | null;
  expiresAt: string | null;
  rejectionReason: string | null;
  uploadedBy: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MovingDriverAvailabilityHistoryEntry {
  id: string;
  movingDriverId: string;
  previous: MovingDriverAvailability | null;
  new: MovingDriverAvailability;
  changedBy: string | null;
  reason: string | null;
  createdAt: Date;
}

export interface MovingVehicle {
  id: string;
  providerProfileId: string;
  organisationId: string | null;
  registrationNumber: string;
  vehicleType: string;
  photoUrl: string | null;
  capacityKg: number | null;
  capacityVolumeCbm: string | null;
  status: MovingVehicleStatus;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface MovingDriver {
  id: string;
  providerProfileId: string;
  organisationId: string | null;
  userId: string | null;
  fullName: string;
  phone: string | null;
  photoUrl: string | null;
  status: MovingDriverStatus;
  verificationStatus: MovingDriverVerification;
  verificationReason: string | null;
  availability: MovingDriverAvailability;
  availabilityReason: string | null;
  isActive: boolean;
  email: string | null;
  driverCode: string | null;
  accountStatus: MovingDriverAccountStatus;
  invitationExpiresAt: string | null;
  invitationAcceptedAt: string | null;
  invitationDeliveryStatus: string;
  invitationDeliveryError: string | null;
  mustChangePassword: boolean;
  tempPasswordExpiresAt: string | null;
  passwordChangedAt: string | null;
  suspendedAt: string | null;
  revokedAt: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MovingJobAssignment {
  id: string;
  movingJobId: string;
  driverId: string;
  vehicleId: string;
  driverName: string | null;
  driverPhone: string | null;
  driverPhotoUrl: string | null;
  vehicleRegistration: string | null;
  vehicleType: string | null;
  vehiclePhotoUrl: string | null;
  assignedBy: string;
  isActive: boolean;
  createdAt: Date;
  revokedAt: string | null;
}

export interface MovingJobLocation {
  movingJobId: string;
  driverId: string;
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  speedMps: number | null;
  heading: number | null;
  recordedAt: string;
}

export type MovingAssessmentStatus =
  | 'requested'
  | 'accepted'
  | 'declined'
  | 'completed'
  | 'cancelled';

export type MovingChangeStatus = 'pending' | 'accepted' | 'rejected' | 'withdrawn';

export type MovingActor = 'customer' | 'provider' | 'provider_staff' | 'system';

export interface MovingJobScope {
  serviceCategories: string[];
  capabilities: string[];
  inventory?: string;
  accessInstructions?: string;
  notes?: string;
  [key: string]: unknown;
}

export interface MovingJobChecklist {
  [itemId: string]: boolean;
}

export interface MovingJob {
  id: string;
  serviceRequestId: string;
  quotationId: string;
  quotationVersion: number;
  customerUserId: string;
  providerProfileId: string;
  providerOrganisationId: string | null;
  assignedStaffUserId: string | null;
  status: MovingJobStatus;
  originLocationId: string | null;
  destinationLocationId: string | null;
  originAddress: string | null;
  destinationAddress: string | null;
  originContactInstructions: string | null;
  destinationContactInstructions: string | null;
  originBuildingName: string | null;
  originFloor: string | null;
  originLiftAvailable: boolean | null;
  originAccessNotes: string | null;
  destinationBuildingName: string | null;
  destinationFloor: string | null;
  destinationLiftAvailable: boolean | null;
  destinationAccessNotes: string | null;
  agreedMoveDate: string | null;
  agreedWindowStart: string | null;
  agreedWindowEnd: string | null;
  scope: MovingJobScope;
  agreedPrice: string;
  currency: string;
  checklist: MovingJobChecklist;
  tenancyId: string | null;
  propertyId: string | null;
  unitId: string | null;
  completionNotes: string | null;
  completionSubmittedAt: string | null;
  completionOutstandingIssue: boolean;
  customerConfirmationStatus: string;
  customerConfirmationNotes: string | null;
  customerConfirmationAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  failedAt: string | null;
  failureReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MovingJobHistoryEntry {
  id: string;
  action: string;
  previousStatus: MovingJobStatus | null;
  newStatus: MovingJobStatus | null;
  changedBy: string;
  changeReason: string | null;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

export interface MovingJobStaffAssignment {
  id: string;
  userId: string;
  label: string | null;
  isActive: boolean;
  assignedBy: string;
  createdAt: Date;
  revokedAt: string | null;
}

export interface MovingJobAssessment {
  id: string;
  movingJobId: string;
  requestedBy: string;
  assignedStaffUserId: string | null;
  status: MovingAssessmentStatus;
  proposedAt: string | null;
  locationId: string | null;
  locationAddress: string | null;
  providerNotes: string | null;
  customerNotes: string | null;
  outcome: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MovingJobScheduleChange {
  id: string;
  movingJobId: string;
  requestedBy: string;
  previousDate: string | null;
  proposedDate: string;
  proposedWindowStart: string | null;
  proposedWindowEnd: string | null;
  reason: string | null;
  status: MovingChangeStatus;
  decidedBy: string | null;
  decidedAt: string | null;
  createdAt: Date;
}

export interface MovingJobAmendment {
  id: string;
  movingJobId: string;
  proposedBy: string;
  reason: string;
  revisedScope: Record<string, unknown>;
  additionalCost: string;
  currency: string;
  status: MovingChangeStatus;
  decidedBy: string | null;
  decidedAt: string | null;
  createdAt: Date;
}

export interface MovingJobAttachment {
  id: string;
  documentId: string;
  kind: string;
  uploadedBy: string;
  createdAt: Date;
}

export interface MovingJobPartyContact {
  name: string | null;
  phone: string | null;
  email: string | null;
}

export interface MovingJobCoordinate {
  latitude: number;
  longitude: number;
}

export interface MovingJobDetail extends MovingJob {
  history: MovingJobHistoryEntry[];
  staff: MovingJobStaffAssignment[];
  assessments: MovingJobAssessment[];
  scheduleChanges: MovingJobScheduleChange[];
  amendments: MovingJobAmendment[];
  attachments: MovingJobAttachment[];
  assignment: MovingJobAssignment | null;
  latestLocation: MovingJobLocation | null;
  customer: MovingJobPartyContact | null;
  provider: MovingJobPartyContact | null;
  originCoordinates: MovingJobCoordinate | null;
  destinationCoordinates: MovingJobCoordinate | null;
}