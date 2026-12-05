-- Migration: 178_seed_arrears_templates_without_users
-- Description: Ensure arrears notification templates exist on fresh databases
-- even when no user account exists at migration time. Migration 092 made
-- notification_templates.created_by nullable and ON DELETE SET NULL.

INSERT INTO notification_templates (template_key, event_type, channel, locale, subject, body, is_active, version, metadata, created_by)
VALUES
  ('arrears.reminder.in_app.en', 'arrears.reminder', 'in_app', 'en',
   'Rent payment reminder',
   'This is a reminder that invoice {{invoiceNumber}} has an outstanding balance of {{amountOutstanding}} {{currency}} (due {{dueDate}}).',
   true, 1, '{}', NULL),
  ('arrears.reminder.email.en', 'arrears.reminder', 'email', 'en',
   'Rent payment reminder for {{propertyTitle}}',
   'Hello, invoice {{invoiceNumber}} for {{propertyTitle}} has an outstanding balance of {{amountOutstanding}} {{currency}} (due {{dueDate}}). Please arrange payment. Thank you.',
   true, 1, '{}', NULL),
  ('arrears.promise.in_app.en', 'arrears.promise', 'in_app', 'en',
   'Upcoming payment promise',
   'Your payment promise for invoice {{invoiceNumber}} is due on {{dueDate}} for {{amountOutstanding}} {{currency}}.',
   true, 1, '{}', NULL),
  ('arrears.missed.in_app.en', 'arrears.missed', 'in_app', 'en',
   'Missed payment promise',
   'Your payment promise for invoice {{invoiceNumber}} ({{amountOutstanding}} {{currency}}) was due on {{dueDate}} and has not been fulfilled. Please contact your landlord or make a new arrangement.',
   true, 1, '{}', NULL),
  ('arrears.resolved.in_app.en', 'arrears.resolved', 'in_app', 'en',
   'Arrears resolved',
   'Your outstanding balance on invoice {{invoiceNumber}} has been settled. Thank you.',
   true, 1, '{}', NULL),
  ('arrears.reminder.in_app.sw', 'arrears.reminder', 'in_app', 'sw',
   'Kikumbusho cha malipo ya kodi',
   'Huu ni ukumbusho kwamba ankara {{invoiceNumber}} ina salio la {{amountOutstanding}} {{currency}} (lililopaswa kulipwa {{dueDate}}).',
   true, 1, '{}', NULL),
  ('arrears.reminder.email.sw', 'arrears.reminder', 'email', 'sw',
   'Kikumbusho cha malipo ya kodi kwa {{propertyTitle}}',
   'Habari, ankara {{invoiceNumber}} ya {{propertyTitle}} ina salio la {{amountOutstanding}} {{currency}} (lililopaswa kulipwa {{dueDate}}). Tafadhali panga malipo. Asante.',
   true, 1, '{}', NULL),
  ('arrears.promise.in_app.sw', 'arrears.promise', 'in_app', 'sw',
   'Ahadi ya malipo inayokuja',
   'Ahadi yako ya malipo ya ankara {{invoiceNumber}} inatarejea {{dueDate}} kwa {{amountOutstanding}} {{currency}}.',
   true, 1, '{}', NULL),
  ('arrears.missed.in_app.sw', 'arrears.missed', 'in_app', 'sw',
   'Ahadi ya malipo iliyokosa',
   'Ahadi yako ya malipo ya ankara {{invoiceNumber}} ({{amountOutstanding}} {{currency}}) ilipaswa kufanyika {{dueDate}} na haijafanyika. Tafadhali wasiliana na mwenye milki au panga mpango mpya.',
   true, 1, '{}', NULL),
  ('arrears.resolved.in_app.sw', 'arrears.resolved', 'in_app', 'sw',
   'Madeni yamerekebishwa',
   'Salio lako kwenye ankara {{invoiceNumber}} limekwisha lipwa. Asante.',
   true, 1, '{}', NULL)
ON CONFLICT (template_key) DO NOTHING;
