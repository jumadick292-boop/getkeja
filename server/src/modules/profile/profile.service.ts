import * as repo from './profile.repository.js';
import { z } from 'zod';
import type {
  CreateSpecializedProfileInput,
  LaundryServicesInput,
  OrganizationProfileInput,
  OrganizationReviewInput,
  PersonalProfileInput,
  ProfileReviewInput,
  ProviderExtensionInput,
  SavedLocationInput,
  ServiceAreaInput,
  UpdateServiceAreaInput,
  UpdateSpecializedProfileInput,
} from './profile.schema.js';
import { profileImageUploadSchema } from './profile.schema.js';
import { ForbiddenError } from '../../shared/errors.js';
import { uploadProfileImage, type UploadedProfileImage } from './profile-image-upload.service.js';
import * as authz from '../auth/authorization.service.js';
import * as providerMedia from './provider-media.service.js';

export const personal = {
  get: (userId: string) => repo.getOrCreatePersonalProfile(userId),
  update: (userId: string, data: PersonalProfileInput) => repo.updatePersonalProfile(userId, data),
};

export const uploads = {
  image: async (
    userId: string,
    input: z.infer<typeof profileImageUploadSchema>,
    file: { buffer: Buffer; mimetype: string; size: number },
  ): Promise<UploadedProfileImage> => {
    if (!(await repo.canUploadProfileImage(userId, input))) {
      throw new ForbiddenError('You cannot upload an image for this profile');
    }
    return uploadProfileImage(userId, input, file);
  },
};

export const specialized = {
  list: (userId: string) => repo.listSpecializedProfiles(userId),
  create: (userId: string, data: CreateSpecializedProfileInput) =>
    repo.createSpecializedProfile(userId, data),
  get: (profileId: string, userId: string) => repo.getSpecializedProfile(profileId, userId),
  update: (profileId: string, userId: string, data: UpdateSpecializedProfileInput) =>
    repo.updateSpecializedProfile(profileId, userId, data),
  submit: (profileId: string, userId: string) => repo.submitProfile(profileId, userId),
  providerExtension: {
    get: (profileId: string, userId: string) => repo.getProviderExtension(profileId, userId),
    upsert: (profileId: string, userId: string, data: ProviderExtensionInput) =>
      repo.upsertProviderExtension(profileId, userId, data),
  },
  laundryServices: {
    get: (extensionId: string, userId: string) => repo.getLaundryServices(extensionId, userId),
    upsert: (extensionId: string, userId: string, data: LaundryServicesInput) =>
      repo.upsertLaundryServices(extensionId, userId, data),
  },
  completion: {
    get: (profileId: string, userId: string) => repo.getCompletionMetadata(profileId, userId),
  },
};

export const locations = {
  save: (userId: string, data: SavedLocationInput) => repo.saveLocation(userId, data),
  list: (userId: string, profileId?: string) => repo.getLocations(userId, profileId),
  delete: (userId: string, locationId: string) => repo.deleteLocation(userId, locationId),
};

export const serviceAreas = {
  add: (userId: string, data: ServiceAreaInput) => repo.addServiceArea(userId, data),
  list: (profileId: string, userId: string) => repo.listServiceAreas(profileId, userId),
  update: (areaId: string, userId: string, data: UpdateServiceAreaInput) =>
    repo.updateServiceArea(areaId, userId, data),
  delete: (areaId: string, userId: string) => repo.deleteServiceArea(areaId, userId),
};

export const verification = {
  list: (profileId: string, userId: string) =>
    repo.listVerificationRecords(profileId, userId),
  queue: (input: { search?: string; status?: string; limit: number; offset: number }) =>
    repo.listProfilesForReview(input),
  review: async (profileId: string, reviewerId: string, data: ProfileReviewInput) => {
    const reviewed = await repo.reviewProfile(profileId, reviewerId, data);
    if (reviewed) {
      await authz.invalidateUserPermissionCache(reviewed.user_id);
    }
    return reviewed;
  },
};

export const organizations = {
  get: (organizationId: string, userId: string) =>
    repo.getOrganizationProfile(organizationId, userId),
  update: (organizationId: string, userId: string, data: OrganizationProfileInput) =>
    repo.updateOrganizationProfile(organizationId, userId, data),
  submit: (organizationId: string, userId: string) =>
    repo.submitOrganizationForReview(organizationId, userId),
  verificationRecords: (organizationId: string, userId: string) =>
    repo.listOrganizationVerificationRecords(organizationId, userId),
  verificationQueue: (input: { search?: string; status?: string; limit: number; offset: number }) =>
    repo.listOrganizationsForReview(input),
  review: (organizationId: string, reviewerId: string, data: OrganizationReviewInput) =>
    repo.reviewOrganization(organizationId, reviewerId, data),
};

export const media = {
  listProfile: (profileId: string, userId: string) =>
    providerMedia.listProfileMedia(profileId, userId),
  listOrganization: (organizationId: string, userId: string) =>
    providerMedia.listOrganizationMedia(organizationId, userId),
  uploadProfileCover: (profileId: string, userId: string, file: Parameters<typeof providerMedia.uploadProfileCover>[2]) =>
    providerMedia.uploadProfileCover(profileId, userId, file),
  uploadOrganizationCover: (organizationId: string, userId: string, file: Parameters<typeof providerMedia.uploadOrganizationCover>[2]) =>
    providerMedia.uploadOrganizationCover(organizationId, userId, file),
  uploadProfilePhotos: (profileId: string, userId: string, files: Parameters<typeof providerMedia.uploadProfilePhotos>[2], caption?: string, categoryId?: string) =>
    providerMedia.uploadProfilePhotos(profileId, userId, files, caption, categoryId),
  uploadOrganizationPhotos: (organizationId: string, userId: string, files: Parameters<typeof providerMedia.uploadOrganizationPhotos>[2], caption?: string, categoryId?: string) =>
    providerMedia.uploadOrganizationPhotos(organizationId, userId, files, caption, categoryId),
  uploadProfileVideo: (profileId: string, userId: string, file: Parameters<typeof providerMedia.uploadProfileVideo>[2], caption?: string, categoryId?: string) =>
    providerMedia.uploadProfileVideo(profileId, userId, file, caption, categoryId),
  uploadOrganizationVideo: (organizationId: string, userId: string, file: Parameters<typeof providerMedia.uploadOrganizationVideo>[2], caption?: string, categoryId?: string) =>
    providerMedia.uploadOrganizationVideo(organizationId, userId, file, caption, categoryId),
  updateProfile: (profileId: string, userId: string, mediaId: string, data: Parameters<typeof providerMedia.updateProfileMedia>[3]) =>
    providerMedia.updateProfileMedia(profileId, userId, mediaId, data),
  updateOrganization: (organizationId: string, userId: string, mediaId: string, data: Parameters<typeof providerMedia.updateOrganizationMedia>[3]) =>
    providerMedia.updateOrganizationMedia(organizationId, userId, mediaId, data),
  deleteProfile: (profileId: string, userId: string, mediaId: string) =>
    providerMedia.deleteProfileMedia(profileId, userId, mediaId),
  deleteOrganization: (organizationId: string, userId: string, mediaId: string) =>
    providerMedia.deleteOrganizationMedia(organizationId, userId, mediaId),
  reorderProfile: (profileId: string, userId: string, mediaIds: string[]) =>
    providerMedia.reorderProfileMedia(profileId, userId, mediaIds),
  reorderOrganization: (organizationId: string, userId: string, mediaIds: string[]) =>
    providerMedia.reorderOrganizationMedia(organizationId, userId, mediaIds),
};
