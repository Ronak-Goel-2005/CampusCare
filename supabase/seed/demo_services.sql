-- Fictional demo catalogue only. Do not represent these as real college policies.
insert into public.services (slug, name, description, is_fictional)
values
('emergency-fee-relief','CampusCare Emergency Fee Relief','Fictional demo support for eligible enrolled students facing fee difficulty.',true),
('learning-continuity-grant','CampusCare Learning Continuity Grant','Fictional demo grant for temporary financial disruption.',true),
('fee-extension','CampusCare Short-Term Fee Extension','Fictional demo option to request additional time to pay fees.',true)
on conflict (slug) do nothing;
