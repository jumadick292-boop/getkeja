import { pool } from '../../db/pool.js';
import { transaction } from '../../db/tx.js';
import type { PoolClient } from 'pg';
import { loadEnv } from '../../config/env.js';
import { ForbiddenError, HttpError, NotFoundError, ValidationError } from '../../shared/errors.js';
import {
  deleteMediaAsset,
  uploadProviderMedia,
  type UploadedMediaAsset,
} from '../landlord/property-media.service.js';
import {
  PROPERTY_MEDIA_LIMITS,
  validateMediaFile,
  validateVideoDuration,
  type MediaFile,
} from '../landlord/property-media.validation.js';

type MediaKind = 'cover' | 'photo' | 'video';

interface Owner {
  kind: 'profile' | 'organization';
  profileId?: string;
  organizationId?: string;
  canManage: boolean;
  publicEligible: boolean;
}

async function resolveProfileOwner(profileId: string, userId: string): Promise<Owner> {
  const result = await pool.query<{
    id: string;
    organizationId: string | null;
    verificationStatus: string;
  }>(
    `SELECT id, organisation_id AS "organizationId", verification_status AS "verificationStatus"
       FROM specialized_profiles
      WHERE id = $1 AND user_id = $2`,
    [profileId, userId],
  );
  const row = result.rows[0];
  if (!row) return { kind: 'profile', profileId, canManage: false, publicEligible: false };
  return {
    kind: 'profile',
    profileId,
    canManage: true,
    publicEligible: row.verificationStatus === 'approved',
  };
}

async function resolveOrganizationOwner(organizationId: string, userId: string): Promise<Owner> {
  const result = await pool.query<{ role: string; verificationStatus: string; isVerified: boolean }>(
    `SELECT om.role, o.verification_status AS "verificationStatus", o.is_verified AS "isVerified"
       FROM organisation_members om
       JOIN organisations o ON o.id = om.organisation_id
      WHERE om.organisation_id = $1 AND om.user_id = $2 AND om.status = 'active'`,
    [organizationId, userId],
  );
  const row = result.rows[0];
  if (!row) return { kind: 'organization', organizationId, canManage: false, publicEligible: false };
  return {
    kind: 'organization',
    organizationId,
    canManage: ['owner', 'admin'].includes(row.role),
    publicEligible: row.isVerified === true && row.verificationStatus === 'verified',
  };
}

function assertOwner(owner: Owner): void {
  if (!owner.canManage) throw new ForbiddenError('You cannot manage this provider media');
}

async function assertAuthorizedCategory(owner: Owner, categoryId: string | null | undefined): Promise<void> {
  if (!categoryId) return;
  const category = owner.kind === 'profile'
    ? await pool.query(
        `SELECT 1
           FROM provider_service_offerings o
           JOIN service_categories sc ON sc.id = o.category_id
          WHERE o.specialized_profile_id = $1
            AND o.category_id = $2
            AND o.status = 'active'
            AND sc.is_active = TRUE
          LIMIT 1`,
        [owner.profileId, categoryId],
      )
    : await pool.query(
        `SELECT 1
           FROM provider_service_offerings o
           JOIN specialized_profiles sp ON sp.id = o.specialized_profile_id
           JOIN service_categories sc ON sc.id = o.category_id
          WHERE sp.organisation_id = $1
            AND o.category_id = $2
            AND o.status = 'active'
            AND sc.is_active = TRUE
          LIMIT 1`,
        [owner.organizationId, categoryId],
      );
  if (!category.rows[0]) {
    throw new ValidationError('The selected service category is not an active offering for this provider');
  }
}

function ownerWhere(owner: Owner): { clause: string; value: string } {
  if (owner.kind === 'profile') return { clause: 'specialized_profile_id = $1', value: owner.profileId! };
  return { clause: 'organization_id = $1', value: owner.organizationId! };
}

export async function listProviderMedia(
  owner: Owner,
  userId: string,
  publicOnly = false,
): Promise<Record<string, unknown>[]> {
  if (!publicOnly) assertOwner(owner);
  const where = ownerWhere(owner);
  const result = await pool.query(
    `SELECT id, media_type AS "mediaType", url, thumbnail_url AS "thumbnailUrl",
            mime_type AS "mimeType", size_bytes AS "sizeBytes", width, height,
            duration_seconds AS "durationSeconds", caption, category_id AS "categoryId",
            publish_status AS "publishStatus", sort_order AS "sortOrder",
            created_at AS "createdAt", updated_at AS "updatedAt"
       FROM provider_portfolio_media
      WHERE ${where.clause}
        ${publicOnly ? "AND publish_status = 'published'" : ''}
      ORDER BY sort_order ASC, created_at ASC`,
    [where.value],
  );
  return result.rows;
}

export async function listProfileMedia(profileId: string, userId: string) {
  return listProviderMedia(await resolveProfileOwner(profileId, userId), userId);
}

export async function listOrganizationMedia(organizationId: string, userId: string) {
  return listProviderMedia(await resolveOrganizationOwner(organizationId, userId), userId);
}

export async function publicProfileMedia(profileId: string) {
  const result = await pool.query(
    `SELECT id, media_type AS "mediaType", url, thumbnail_url AS "thumbnailUrl",
            mime_type AS "mimeType", width, height, duration_seconds AS "durationSeconds",
            caption, category_id AS "categoryId", sort_order AS "sortOrder"
       FROM provider_portfolio_media
      WHERE specialized_profile_id = $1
        AND publish_status = 'published'
      ORDER BY sort_order ASC, created_at ASC`,
    [profileId],
  );
  return result.rows;
}

async function insertMedia(
  owner: Owner,
  userId: string,
  kind: MediaKind,
  asset: UploadedMediaAsset,
  caption?: string,
  categoryId?: string,
  sortOrder = 0,
  client?: PoolClient,
) {
  const db = client ?? pool;
  const result = await db.query(
    `INSERT INTO provider_portfolio_media
      (specialized_profile_id, organization_id, media_type, url, public_id,
       thumbnail_url, mime_type, size_bytes, width, height, duration_seconds,
       caption, category_id, publish_status, sort_order, uploaded_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'draft',$14,$15)
     RETURNING id, media_type AS "mediaType", url, thumbnail_url AS "thumbnailUrl",
               mime_type AS "mimeType", size_bytes AS "sizeBytes", width, height,
               duration_seconds AS "durationSeconds", caption, category_id AS "categoryId",
               publish_status AS "publishStatus", sort_order AS "sortOrder",
               created_at AS "createdAt", updated_at AS "updatedAt"`,
    [
      owner.kind === 'profile' ? owner.profileId : null,
      owner.kind === 'organization' ? owner.organizationId : null,
      kind,
      asset.url,
      asset.publicId,
      kind === 'video' ? getVideoThumbnailUrl(asset.publicId) : null,
      asset.mimeType,
      asset.sizeBytes,
      asset.width,
      asset.height,
      asset.durationSeconds,
      caption ?? null,
      categoryId ?? null,
      sortOrder,
      userId,
    ],
  );
  return result.rows[0];
}

function getVideoThumbnailUrl(publicId: string): string | null {
  const env = loadEnv();
  if (!env.CLOUDINARY_CLOUD_NAME) return null;
  return `https://res.cloudinary.com/${env.CLOUDINARY_CLOUD_NAME}/video/upload/so_1,w_640,h_360,c_fill,q_auto/${publicId}.jpg`;
}

export async function uploadProfileCover(profileId: string, userId: string, file: MediaFile) {
  const owner = await resolveProfileOwner(profileId, userId);
  assertOwner(owner);
  return uploadCover(owner, userId, file);
}

export async function uploadOrganizationCover(organizationId: string, userId: string, file: MediaFile) {
  const owner = await resolveOrganizationOwner(organizationId, userId);
  assertOwner(owner);
  return uploadCover(owner, userId, file);
}

async function uploadCover(owner: Owner, userId: string, file: MediaFile) {
  await validateMediaFile(file, 'image');
  const folderOwner = owner.kind === 'profile'
    ? `getkeja/providers/profiles/${owner.profileId}`
    : `getkeja/providers/organizations/${owner.organizationId}`;
  const asset = await uploadProviderMedia(file, 'image', `${folderOwner}/cover`);
  try {
    return await transaction(async (client) => {
      const old = await client.query<{ publicId: string }>(
        `SELECT public_id AS "publicId" FROM provider_portfolio_media
          WHERE ${owner.kind === 'profile' ? 'specialized_profile_id' : 'organization_id'} = $1
            AND media_type = 'cover'
          FOR UPDATE`,
        [owner.kind === 'profile' ? owner.profileId : owner.organizationId],
      );
      await client.query(
        `DELETE FROM provider_portfolio_media
          WHERE ${owner.kind === 'profile' ? 'specialized_profile_id' : 'organization_id'} = $1
            AND media_type = 'cover'`,
        [owner.kind === 'profile' ? owner.profileId : owner.organizationId],
      );
      if (old.rows[0]) await deleteMediaAsset(old.rows[0].publicId, 'image');
      return insertMedia(owner, userId, 'cover', asset, undefined, undefined, 0, client);
    });
  } catch (error) {
    await deleteMediaAsset(asset.publicId, 'image').catch(() => undefined);
    throw error;
  }
}

export async function uploadProfilePhotos(profileId: string, userId: string, files: MediaFile[], caption?: string, categoryId?: string) {
  const owner = await resolveProfileOwner(profileId, userId);
  assertOwner(owner);
  return uploadPhotos(owner, userId, files, caption, categoryId);
}

export async function uploadOrganizationPhotos(organizationId: string, userId: string, files: MediaFile[], caption?: string, categoryId?: string) {
  const owner = await resolveOrganizationOwner(organizationId, userId);
  assertOwner(owner);
  return uploadPhotos(owner, userId, files, caption, categoryId);
}

async function uploadPhotos(owner: Owner, userId: string, files: MediaFile[], caption?: string, categoryId?: string) {
  if (!files.length) throw new HttpError('No image files provided', 400);
  if (files.length > 30) throw new HttpError('At most 30 portfolio photos can be uploaded at once', 400);
  await assertAuthorizedCategory(owner, categoryId);
  await Promise.all(files.map((file) => validateMediaFile(file, 'image')));
  const where = ownerWhere(owner);
  const existing = await pool.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM provider_portfolio_media
      WHERE ${where.clause} AND media_type = 'photo'`,
    [where.value],
  );
  const existingCount = Number(existing.rows[0]?.count ?? 0);
  if (existingCount + files.length > PROPERTY_MEDIA_LIMITS.maxImagesPerProperty) {
    throw new HttpError('A provider can have at most 30 portfolio photos', 400);
  }
  const assets: UploadedMediaAsset[] = [];
  try {
    for (const file of files) {
      const folderOwner = owner.kind === 'profile'
        ? `getkeja/providers/profiles/${owner.profileId}`
        : `getkeja/providers/organizations/${owner.organizationId}`;
      assets.push(await uploadProviderMedia(file, 'image', `${folderOwner}/portfolio`));
    }
    return await transaction(async (client) => {
      const stored = [];
      for (const [index, asset] of assets.entries()) {
        stored.push(await insertMedia(owner, userId, 'photo', asset, caption, categoryId, existingCount + index, client));
      }
      return stored;
    });
  } catch (error) {
    await Promise.all(assets.map((asset) => deleteMediaAsset(asset.publicId, 'image').catch(() => undefined)));
    throw error;
  }
}

export async function uploadProfileVideo(profileId: string, userId: string, file: MediaFile, caption?: string, categoryId?: string) {
  const owner = await resolveProfileOwner(profileId, userId);
  assertOwner(owner);
  return uploadVideo(owner, userId, file, caption, categoryId);
}

export async function uploadOrganizationVideo(organizationId: string, userId: string, file: MediaFile, caption?: string, categoryId?: string) {
  const owner = await resolveOrganizationOwner(organizationId, userId);
  assertOwner(owner);
  return uploadVideo(owner, userId, file, caption, categoryId);
}

async function uploadVideo(owner: Owner, userId: string, file: MediaFile, caption?: string, categoryId?: string) {
  await validateMediaFile(file, 'video');
  await assertAuthorizedCategory(owner, categoryId);
  const folderOwner = owner.kind === 'profile'
    ? `getkeja/providers/profiles/${owner.profileId}`
    : `getkeja/providers/organizations/${owner.organizationId}`;
  const asset = await uploadProviderMedia(file, 'video', `${folderOwner}/portfolio`);
  try {
    validateVideoDuration(asset.durationSeconds);
  } catch (error) {
    await deleteMediaAsset(asset.publicId, 'video').catch(() => undefined);
    throw error;
  }
  try {
    return await transaction(async (client) => {
      return insertMedia(owner, userId, 'video', asset, caption, categoryId, 100, client);
    });
  } catch (error) {
    await deleteMediaAsset(asset.publicId, 'video').catch(() => undefined);
    throw error;
  }
}

export async function updateProviderMedia(
  owner: Owner,
  userId: string,
  mediaId: string,
  data: { caption?: string | null; categoryId?: string | null; sortOrder?: number; publishStatus?: 'draft' | 'published' | 'rejected' },
) {
  assertOwner(owner);
  const where = ownerWhere(owner);
  const existing = await pool.query<{ mediaType: MediaKind }>(
    `SELECT media_type AS "mediaType" FROM provider_portfolio_media
      WHERE id = $1 AND ${where.clause}`,
    [mediaId, where.value],
  );
  if (!existing.rows[0]) throw new NotFoundError('Media');
  if (data.publishStatus === 'published' && !owner.publicEligible) {
    throw new ForbiddenError('Public media requires an approved provider or organization profile');
  }
  if (data.categoryId !== undefined && data.categoryId !== null) {
    await assertAuthorizedCategory(owner, data.categoryId);
  }
  const values: unknown[] = [mediaId, where.value];
  const setters: string[] = [];
  if (data.caption !== undefined) {
    values.push(data.caption);
    setters.push(`caption = $${values.length}`);
  }
  if (data.categoryId !== undefined) {
    values.push(data.categoryId);
    setters.push(`category_id = $${values.length}`);
  }
  if (data.sortOrder !== undefined) {
    values.push(data.sortOrder);
    setters.push(`sort_order = $${values.length}`);
  }
  if (data.publishStatus !== undefined) {
    values.push(data.publishStatus);
    setters.push(`publish_status = $${values.length}`);
  }
  setters.push('updated_at = NOW()');
  if (setters.length === 1) return listProviderMedia(owner, userId);
  const result = await pool.query(
    `UPDATE provider_portfolio_media
        SET ${setters.join(', ')}
      WHERE id = $1 AND ${owner.kind === 'profile' ? 'specialized_profile_id' : 'organization_id'} = $2
      RETURNING id, media_type AS "mediaType", url, thumbnail_url AS "thumbnailUrl",
                mime_type AS "mimeType", size_bytes AS "sizeBytes", width, height,
                duration_seconds AS "durationSeconds", caption, category_id AS "categoryId",
                publish_status AS "publishStatus", sort_order AS "sortOrder",
                created_at AS "createdAt", updated_at AS "updatedAt"`,
    values,
  );
  return result.rows[0] ?? null;
}

export async function updateProfileMedia(profileId: string, userId: string, mediaId: string, data: Parameters<typeof updateProviderMedia>[3]) {
  return updateProviderMedia(await resolveProfileOwner(profileId, userId), userId, mediaId, data);
}

export async function updateOrganizationMedia(organizationId: string, userId: string, mediaId: string, data: Parameters<typeof updateProviderMedia>[3]) {
  return updateProviderMedia(await resolveOrganizationOwner(organizationId, userId), userId, mediaId, data);
}

export async function reorderProfileMedia(profileId: string, userId: string, mediaIds: string[]) {
  return reorderProviderMedia(await resolveProfileOwner(profileId, userId), mediaIds);
}

export async function reorderOrganizationMedia(organizationId: string, userId: string, mediaIds: string[]) {
  return reorderProviderMedia(await resolveOrganizationOwner(organizationId, userId), mediaIds);
}

async function reorderProviderMedia(owner: Owner, mediaIds: string[]) {
  assertOwner(owner);
  if (!mediaIds.length) throw new ValidationError('Media order cannot be empty');
  if (new Set(mediaIds).size !== mediaIds.length) {
    throw new ValidationError('Media order contains duplicate items');
  }
  const ownerColumn = owner.kind === 'profile' ? 'specialized_profile_id' : 'organization_id';
  const ownerId = owner.kind === 'profile' ? owner.profileId : owner.organizationId;
  return transaction(async (client) => {
    const existing = await client.query<{ id: string }>(
      `SELECT id FROM provider_portfolio_media
        WHERE ${ownerColumn} = $1
          AND id = ANY($2::uuid[])`,
      [ownerId, mediaIds],
    );
    if (existing.rowCount !== mediaIds.length) {
      throw new ForbiddenError('Cannot reorder media outside this provider portfolio');
    }
    for (const [index, mediaId] of mediaIds.entries()) {
      await client.query(
        `UPDATE provider_portfolio_media
            SET sort_order = $1, updated_at = NOW()
          WHERE id = $2 AND ${ownerColumn} = $3`,
        [index, mediaId, ownerId],
      );
    }
    return { mediaIds, sortOrderUpdated: true };
  });
}

export async function deleteProviderMedia(owner: Owner, userId: string, mediaId: string) {
  assertOwner(owner);
  const where = ownerWhere(owner);
  const result = await pool.query<{ publicId: string; mediaType: 'cover' | 'photo' | 'video' }>(
    `SELECT public_id AS "publicId", media_type AS "mediaType"
       FROM provider_portfolio_media
      WHERE id = $1 AND ${where.clause}`,
    [mediaId, where.value],
  );
  if (!result.rows[0]) throw new NotFoundError('Media');
  await deleteMediaAsset(result.rows[0].publicId, result.rows[0].mediaType === 'video' ? 'video' : 'image');
  await pool.query(
    `DELETE FROM provider_portfolio_media WHERE id = $1 AND ${where.clause}`,
    [mediaId, where.value],
  );
  return { deleted: true };
}

export async function deleteProfileMedia(profileId: string, userId: string, mediaId: string) {
  return deleteProviderMedia(await resolveProfileOwner(profileId, userId), userId, mediaId);
}

export async function deleteOrganizationMedia(organizationId: string, userId: string, mediaId: string) {
  return deleteProviderMedia(await resolveOrganizationOwner(organizationId, userId), userId, mediaId);
}
