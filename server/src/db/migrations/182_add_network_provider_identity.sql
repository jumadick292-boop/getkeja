-- Add a dedicated Networking/Wi-Fi/Internet provider identity.
ALTER TYPE profile_category ADD VALUE IF NOT EXISTS 'network_service_provider';
