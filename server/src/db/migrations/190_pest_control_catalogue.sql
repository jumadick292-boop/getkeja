-- Pest control category and capabilities.
INSERT INTO service_categories (id, domain, name, description, sort_order) VALUES
  ('pest_control_general', 'pest_control', 'Pest Control',
   'Inspection and pest-control treatments for residential and commercial properties', 190)
ON CONFLICT (id) DO UPDATE SET
  domain = EXCLUDED.domain,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  sort_order = EXCLUDED.sort_order;

INSERT INTO service_capabilities (id, domain, name, description, sort_order) VALUES
  ('pest_inspection', 'pest_control', 'Pest inspection', 'Inspection and pest identification', 10),
  ('pest_cockroaches', 'pest_control', 'Cockroach control', 'Cockroach and crawling-insect treatment', 20),
  ('pest_bedbugs', 'pest_control', 'Bedbug treatment', 'Bedbug inspection and treatment', 30),
  ('pest_rodents', 'pest_control', 'Rodent control', 'Rodent inspection and control', 40),
  ('pest_termite', 'pest_control', 'Termite treatment', 'Termite inspection and treatment', 50),
  ('pest_mosquito', 'pest_control', 'Flying-insect control', 'Mosquito and flying-insect treatment', 60),
  ('pest_fumigation', 'pest_control', 'Fumigation', 'Licensed fumigation treatment where appropriate', 70),
  ('pest_preventive', 'pest_control', 'Preventive treatment', 'Recurring or preventive pest-control service', 80)
ON CONFLICT (id) DO UPDATE SET
  domain = EXCLUDED.domain,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  sort_order = EXCLUDED.sort_order;
