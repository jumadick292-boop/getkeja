-- Migration: 201_provider_verification_request_changes_status
-- Description: Allow provider verification records to represent requested changes explicitly.

ALTER TYPE profile_verification_status ADD VALUE IF NOT EXISTS 'request_changes';
