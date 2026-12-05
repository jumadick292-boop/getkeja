import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../auth/auth.middleware.js';
import { requireAnyPlatformRole } from '../auth/authorization.middleware.js';
import { createRateLimiter } from '../../middleware/rate-limit.js';
import * as controller from './profile.controller.js';
import { receiveProfileImage } from './profile-image-upload.middleware.js';
import {
  createPersonalProfileSchema,
  profileReviewQueueQuerySchema,
  createSpecializedProfileSchema,
  laundryServicesSchema,
  organizationReviewSchema,
  organizationReviewQueueQuerySchema,
  organizationIdParamsSchema,
  organizationProfileSchema,
  profileIdParamsSchema,
  profileIdQuerySchema,
  placeIdParamsSchema,
  placeSearchQuerySchema,
  profileImageUploadSchema,
  profileReviewSchema,
  providerExtensionIdParamsSchema,
  providerExtensionSchema,
  saveLocationSchema,
  savedLocationIdParamsSchema,
  serviceAreaSchema,
  serviceAreaIdParamsSchema,
  serviceAreasProfileParamsSchema,
  updateServiceAreaSchema,
  updateSpecializedProfileSchema,
  verificationDocumentIdParamsSchema,
  verificationDocumentSchema,
  updateProviderMediaSchema,
  providerMediaIdParamsSchema,
  providerOrganizationMediaIdParamsSchema,
  reorderProviderMediaSchema,
} from './profile.schema.js';
import { receiveVerificationDocument } from './verification-document-upload.middleware.js';
import { receiveProviderCover, receiveProviderImages, receiveProviderVideo } from './provider-media.middleware.js';

const router = Router();
router.use(requireAuth);
const requireVerificationRole = requireAnyPlatformRole(['super_admin']);
const placesRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 30,
  keyPrefix: 'profile:places',
  identifierField: 'userId',
});

router.get('/profile/personal', controller.getPersonal);
router.patch('/profile/personal', validate(createPersonalProfileSchema), controller.updatePersonal);
router.post(
  '/profile/uploads/image',
  createRateLimiter({
    windowMs: 60 * 60 * 1000,
    max: 20,
    keyPrefix: 'profile:image-upload',
    identifierField: 'userId',
  }),
  receiveProfileImage,
  validate(profileImageUploadSchema),
  controller.uploadImage,
);

router.get('/profiles', controller.listSpecialized);
router.post('/profiles', validate(createSpecializedProfileSchema), controller.createSpecialized);
router.get('/profiles/:id', validate(profileIdParamsSchema, 'params'), controller.getSpecialized);
router.patch(
  '/profiles/:id',
  validate(profileIdParamsSchema, 'params'),
  validate(updateSpecializedProfileSchema),
  controller.updateSpecialized,
);
router.get('/profiles/:id/media', validate(profileIdParamsSchema, 'params'), controller.listProfileMedia);
router.post(
  '/profiles/:id/media/cover',
  validate(profileIdParamsSchema, 'params'),
  receiveProviderCover,
  controller.uploadProfileCover,
);
router.post(
  '/profiles/:id/media/photos',
  validate(profileIdParamsSchema, 'params'),
  receiveProviderImages,
  controller.uploadProfilePhotos,
);
router.post(
  '/profiles/:id/media/video',
  validate(profileIdParamsSchema, 'params'),
  receiveProviderVideo,
  controller.uploadProfileVideo,
);
router.patch(
  '/profiles/:id/media/:mediaId',
  validate(providerMediaIdParamsSchema, 'params'),
  validate(updateProviderMediaSchema),
  controller.updateProfileMedia,
);
router.delete(
  '/profiles/:id/media/:mediaId',
  validate(providerMediaIdParamsSchema, 'params'),
  controller.deleteProfileMedia,
);
router.put(
  '/profiles/:id/media/reorder',
  validate(profileIdParamsSchema, 'params'),
  validate(reorderProviderMediaSchema),
  controller.reorderProfileMedia,
);
router.post('/profiles/:id/submit', validate(profileIdParamsSchema, 'params'), controller.submitSpecialized);
router.get('/profiles/:id/completion', validate(profileIdParamsSchema, 'params'), controller.getCompletion);
router.put('/profiles/:id/completion', validate(profileIdParamsSchema, 'params'), controller.getCompletion);
router.get(
  '/profiles/:id/verification-records',
  validate(profileIdParamsSchema, 'params'),
  controller.listVerification,
);
router.get('/profiles/:id/verification-documents', validate(profileIdParamsSchema, 'params'), controller.listProfileVerificationDocuments);
router.post(
  '/profiles/:id/verification-documents',
  validate(profileIdParamsSchema, 'params'), receiveVerificationDocument,
  validate(verificationDocumentSchema), controller.uploadProfileVerificationDocument,
);
router.get(
  '/organizations/:organizationId/profile/verification-documents',
  validate(organizationIdParamsSchema, 'params'), controller.listOrganizationVerificationDocuments,
);
router.post(
  '/organizations/:organizationId/profile/verification-documents',
  validate(organizationIdParamsSchema, 'params'), receiveVerificationDocument,
  validate(verificationDocumentSchema), controller.uploadOrganizationVerificationDocument,
);
router.get(
  '/verification-documents/:documentId/download-url',
  validate(verificationDocumentIdParamsSchema, 'params'), controller.verificationDocumentDownloadUrl,
);

router.post('/locations', validate(saveLocationSchema), controller.saveLocation);
router.get('/locations', validate(profileIdQuerySchema, 'query'), controller.listLocations);
router.delete('/locations/:locationId', validate(savedLocationIdParamsSchema, 'params'), controller.deleteLocation);
router.get('/places/autocomplete', placesRateLimiter, validate(placeSearchQuerySchema, 'query'), controller.searchPlaces);
router.get('/places/:placeId', placesRateLimiter, validate(placeIdParamsSchema, 'params'), controller.getPlace);

router.post('/service-areas', validate(serviceAreaSchema), controller.addServiceArea);
router.get(
  '/service-areas/:profileId',
  validate(serviceAreasProfileParamsSchema, 'params'),
  controller.listServiceAreas,
);
router.patch(
  '/service-areas/:areaId',
  validate(serviceAreaIdParamsSchema, 'params'),
  validate(updateServiceAreaSchema),
  controller.updateServiceArea,
);
router.delete(
  '/service-areas/:areaId',
  validate(serviceAreaIdParamsSchema, 'params'),
  controller.deleteServiceArea,
);

router.get(
  '/profiles/:id/provider-extension',
  validate(profileIdParamsSchema, 'params'),
  controller.getProviderExtension,
);
router.put(
  '/profiles/:id/provider-extension',
  validate(profileIdParamsSchema, 'params'),
  validate(providerExtensionSchema),
  controller.upsertProviderExtension,
);
router.get(
  '/provider-extensions/:providerProfileId/laundry-services',
  validate(providerExtensionIdParamsSchema, 'params'),
  controller.getLaundryServices,
);
router.put(
  '/provider-extensions/:providerProfileId/laundry-services',
  validate(providerExtensionIdParamsSchema, 'params'),
  validate(laundryServicesSchema),
  controller.upsertLaundryServices,
);

router.get(
  '/organizations/:organizationId/profile',
  validate(organizationIdParamsSchema, 'params'),
  controller.getOrganizationProfile,
);
router.get(
  '/organizations/:organizationId/media',
  validate(organizationIdParamsSchema, 'params'),
  controller.listOrganizationMedia,
);
router.post(
  '/organizations/:organizationId/media/cover',
  validate(organizationIdParamsSchema, 'params'),
  receiveProviderCover,
  controller.uploadOrganizationCover,
);
router.post(
  '/organizations/:organizationId/media/photos',
  validate(organizationIdParamsSchema, 'params'),
  receiveProviderImages,
  controller.uploadOrganizationPhotos,
);
router.post(
  '/organizations/:organizationId/media/video',
  validate(organizationIdParamsSchema, 'params'),
  receiveProviderVideo,
  controller.uploadOrganizationVideo,
);
router.patch(
  '/organizations/:organizationId/media/:mediaId',
  validate(providerOrganizationMediaIdParamsSchema, 'params'),
  validate(updateProviderMediaSchema),
  controller.updateOrganizationMedia,
);
router.delete(
  '/organizations/:organizationId/media/:mediaId',
  validate(providerOrganizationMediaIdParamsSchema, 'params'),
  controller.deleteOrganizationMedia,
);
router.put(
  '/organizations/:organizationId/media/reorder',
  validate(organizationIdParamsSchema, 'params'),
  validate(reorderProviderMediaSchema),
  controller.reorderOrganizationMedia,
);
router.patch(
  '/organizations/:organizationId/profile',
  validate(organizationIdParamsSchema, 'params'),
  validate(organizationProfileSchema),
  controller.updateOrganizationProfile,
);
router.post(
  '/organizations/:organizationId/profile/submit',
  validate(organizationIdParamsSchema, 'params'),
  controller.submitOrganizationProfile,
);
router.get(
  '/organizations/:organizationId/profile/verification-records',
  validate(organizationIdParamsSchema, 'params'),
  controller.organizationVerificationRecords,
);

router.get('/admin/verification-queue', requireVerificationRole, validate(profileReviewQueueQuerySchema, 'query'), controller.profileReviewQueue);
router.get(
  '/admin/profiles/:id/verification-documents', requireVerificationRole,
  validate(profileIdParamsSchema, 'params'), controller.adminListProfileVerificationDocuments,
);
router.get(
  '/admin/verification-documents/:documentId/download-url', requireVerificationRole,
  validate(verificationDocumentIdParamsSchema, 'params'), controller.adminVerificationDocumentDownloadUrl,
);
router.post(
  '/admin/profiles/:id/review',
  requireVerificationRole,
  validate(profileIdParamsSchema, 'params'),
  validate(profileReviewSchema),
  controller.reviewProfile,
);
router.get(
  '/admin/organization-verification-queue',
  requireVerificationRole,
  validate(organizationReviewQueueQuerySchema, 'query'),
  controller.organizationReviewQueue,
);
router.get(
  '/admin/organizations/:organizationId/verification-documents', requireVerificationRole,
  validate(organizationIdParamsSchema, 'params'), controller.adminListOrganizationVerificationDocuments,
);
router.post(
  '/admin/organizations/:organizationId/review',
  requireVerificationRole,
  validate(organizationIdParamsSchema, 'params'),
  validate(organizationReviewSchema),
  controller.reviewOrganization,
);

export function createProfileRouter() {
  return router;
}
