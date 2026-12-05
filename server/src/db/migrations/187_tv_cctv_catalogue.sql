-- Seed TV/CCTV categories and capabilities in a separate transaction.
INSERT INTO service_categories (id, domain, name, description, sort_order) VALUES
  ('tv_installation', 'technical_installation', 'TV Installation & Mounting',
   'TV wall mounting, stand setup, repositioning and cable management', 340),
  ('cctv_installation', 'technical_installation', 'CCTV & Security Camera Installation',
   'CCTV camera placement, cabling, recorder setup and testing', 350)
ON CONFLICT (id) DO UPDATE SET
  domain = EXCLUDED.domain,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  sort_order = EXCLUDED.sort_order;

INSERT INTO service_capabilities (id, domain, name, description, sort_order) VALUES
  ('tech_tv_wall_mount', 'technical_installation', 'TV wall mounting', 'Wall or surface TV mounting', 10),
  ('tech_tv_stand', 'technical_installation', 'TV stand installation', 'Stand or repositioning setup', 20),
  ('tech_tv_cable', 'technical_installation', 'Cable concealment', 'Cable and signal management', 30),
  ('tech_cctv_indoor', 'technical_installation', 'Indoor CCTV', 'Indoor camera installation', 40),
  ('tech_cctv_outdoor', 'technical_installation', 'Outdoor CCTV', 'Outdoor camera installation', 50),
  ('tech_cctv_wired', 'technical_installation', 'Wired CCTV', 'Wired camera and recorder cabling', 60),
  ('tech_cctv_wireless', 'technical_installation', 'Wireless CCTV', 'Wireless camera setup', 70),
  ('tech_cctv_testing', 'technical_installation', 'CCTV testing', 'Camera coverage and recorder testing', 80)
ON CONFLICT (id) DO UPDATE SET
  domain = EXCLUDED.domain,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  sort_order = EXCLUDED.sort_order;
