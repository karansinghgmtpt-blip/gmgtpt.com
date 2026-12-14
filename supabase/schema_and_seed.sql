-- ============================================================================
-- GMG TRANSPORT LLC — PostgreSQL / Supabase Schema & Seed Script
-- Compatible with PostgreSQL 15+ and Supabase SQL Editor
-- ============================================================================

CREATE TABLE IF NOT EXISTS fleet (
  id SERIAL PRIMARY KEY,
  unit_code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  truck_type TEXT NOT NULL,
  container_capacity TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Available',
  image_url TEXT NOT NULL,
  notes TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS passenger_fleet (
  id SERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  image_url TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  capacity_en TEXT NOT NULL,
  capacity_ar TEXT NOT NULL,
  desc_en TEXT NOT NULL,
  desc_ar TEXT NOT NULL,
  alt_text TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public_drivers (
  id SERIAL PRIMARY KEY,
  driver_code TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  exp_years INTEGER NOT NULL,
  languages_en TEXT NOT NULL,
  languages_ar TEXT NOT NULL,
  bio_en TEXT NOT NULL,
  bio_ar TEXT NOT NULL,
  accent_hue TEXT NOT NULL DEFAULT '#16355B',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS customer_reviews (
  id SERIAL PRIMARY KEY,
  review_slug TEXT NOT NULL UNIQUE,
  reviewer_name TEXT NOT NULL,
  role_en TEXT NOT NULL,
  role_ar TEXT NOT NULL,
  quote_en TEXT NOT NULL,
  quote_ar TEXT NOT NULL,
  rating INTEGER NOT NULL DEFAULT 5,
  is_featured BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS faq_items (
  id SERIAL PRIMARY KEY,
  faq_key TEXT NOT NULL UNIQUE,
  question_en TEXT NOT NULL,
  answer_en TEXT NOT NULL,
  question_ar TEXT,
  answer_ar TEXT,
  category TEXT NOT NULL DEFAULT 'General',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS company_licenses (
  id SERIAL PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  title_en TEXT NOT NULL,
  title_ar TEXT NOT NULL,
  detail_en TEXT NOT NULL,
  detail_ar TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS site_content (
  id SERIAL PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  value TEXT NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS settings (
  id SERIAL PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  value TEXT NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bookings (
  id SERIAL PRIMARY KEY,
  booking_ref TEXT NOT NULL UNIQUE,
  customer_name TEXT NOT NULL,
  company_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  pickup_location TEXT NOT NULL,
  delivery_location TEXT NOT NULL,
  container_size TEXT NOT NULL,
  truck_type TEXT NOT NULL,
  loading_date TEXT NOT NULL,
  additional_instructions TEXT,
  status TEXT NOT NULL DEFAULT 'Pending Review',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS enquiries (
  id SERIAL PRIMARY KEY,
  enquiry_type TEXT NOT NULL,
  name TEXT NOT NULL,
  company_name TEXT,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  service_type TEXT,
  pickup_location TEXT,
  delivery_location TEXT,
  container_size TEXT,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'New',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- SEED DATA
-- ============================================================================

INSERT INTO settings (key, value) VALUES
  ('company_name', 'GMG TRANSPORT LLC'),
  ('established_year', '2022'),
  ('vat_enabled', 'true'),
  ('vat_rate_percent', '5'),
  ('currency', 'AED'),
  ('invoice_prefix', 'GMG-INV'),
  ('quote_prefix', 'GMG-QT'),
  ('whatsapp_number', '971502728715'),
  ('office_location', 'Dubai, United Arab Emirates')
ON CONFLICT (key) DO NOTHING;

INSERT INTO site_content (key, title, value) VALUES
  ('hero_headline', 'Hero Headline', 'MOVING DUBAI. CONNECTING BUSINESSES.'),
  ('hero_subtitle', 'Hero Subtitle', 'Your Reliable Transportation Partner Across the UAE.'),
  ('secondary_tagline', 'Secondary Tagline', 'YOUR TRUSTED LOGISTICS PARTNER.'),
  ('about_intro', 'About Introduction', 'Established in 2022 in the United Arab Emirates, GMG TRANSPORT LLC provides dependable container haulage, port-to-warehouse freight movement, and flatbed cargo transport across all seven Emirates.'),
  ('contact_phone', 'Operations Phone', '+971 50 2728715'),
  ('contact_email', 'Operations Email', 'karansinghgmtpt@gmail.com'),
  ('office_address', 'Office Address', 'Dubai, United Arab Emirates'),
  ('sharjah_hub_address', 'Sharjah Operations Hub (EN)', 'Sharjah Industrial Area 12, UAE (Serving Dubai & All 7 Emirates)'),
  ('sharjah_hub_address_ar', 'Sharjah Operations Hub (AR)', 'المنطقة الصناعية 12، الشارقة، الإمارات العربية المتحدة'),
  ('working_hours_en', 'Working Hours (EN)', 'Trip Dispatch: Open 24/7 · Office Desk: Mon–Sun 08:00 AM – 08:00 PM GST'),
  ('working_hours_ar', 'Working Hours (AR)', 'عمليات النقل والتنسيق: يومياً 24 ساعة · المكتب: 08:00 ص – 08:00 م')
ON CONFLICT (key) DO NOTHING;

INSERT INTO fleet (unit_code, title, truck_type, container_capacity, status, image_url, notes) VALUES
  ('GMG-UNIT-01', '40ft Container Prime Mover & Skeletal Chassis', '40ft Container Truck', '40ft / 20ft', 'Available', '/src/assets/images/fleet_container_chassis_1795545268962.jpg', 'Port-to-warehouse intermodal haulage unit'),
  ('GMG-UNIT-02', '40ft Container Prime Mover & Skeletal Chassis', '40ft Container Truck', '40ft / 20ft', 'Available', '/src/assets/images/hero_dubai_container_truck_1795545269245.jpg', 'Jebel Ali & KIZAD corridor operations'),
  ('GMG-UNIT-03', '40ft Container Prime Mover & Skeletal Chassis', '40ft Container Truck', '40ft / 20ft', 'Available', '/src/assets/images/fleet_container_chassis_1795545268962.jpg', 'Long-haul Emirates inter-city container unit'),
  ('GMG-UNIT-04', '20ft Container Transport Truck', '20ft Container Truck', '20ft', 'Available', '/src/assets/images/service_port_jebel_ali_1795545267662.jpg', 'High-turnaround 20ft port & empty shifting unit'),
  ('GMG-UNIT-05', '20ft Container Transport Truck', '20ft Container Truck', '20ft', 'Available', '/src/assets/images/service_port_jebel_ali_1795545267662.jpg', 'Dubai & Sharjah industrial park container unit'),
  ('GMG-UNIT-06', '20ft Container Transport Truck', '20ft Container Truck', '20ft', 'Available', '/src/assets/images/fleet_container_chassis_1795545268962.jpg', 'Warehouse-to-warehouse 20ft dedicated unit'),
  ('GMG-UNIT-07', '40ft Flatbed Semi-Trailer Truck', 'Flatbed Trailer', '20ft / 40ft / Open Cargo', 'Available', '/src/assets/images/service_flatbed_industrial_1795545269312.jpg', 'Steel, machinery & oversized commercial cargo'),
  ('GMG-UNIT-08', '40ft Flatbed Semi-Trailer Truck', 'Flatbed Trailer', '20ft / 40ft / Open Cargo', 'Available', '/src/assets/images/service_flatbed_industrial_1795545269312.jpg', 'Industrial material & Mussafah corridor transport'),
  ('GMG-UNIT-09', 'Heavy Prime Mover & Multi-Axle Chassis', '40ft Container Truck', '20ft / 40ft', 'Available', '/src/assets/images/about_warehouse_logistics_1795545270625.jpg', 'Heavy container & commercial freight unit')
ON CONFLICT (unit_code) DO NOTHING;

INSERT INTO passenger_fleet (slug, image_url, name_en, name_ar, capacity_en, capacity_ar, desc_en, desc_ar, alt_text, sort_order) VALUES
  ('suv', '/src/assets/images/fleet_executive_suv_1796136050614.jpg', 'Executive Luxury SUV', 'سيارة دفع رباعي تنفيذية', 'Up to 6 Passengers · 5 Bags', 'حتى 6 ركاب · 5 حقائب', 'Ideal for airport arrivals, executive meetings, and private UAE family transfers.', 'مثالية لاستقبال المطار واجتماعات الأعمال والنقل العائلي الخاص.', 'GMG Transport LLC dark navy executive passenger SUV at a UAE hotel entrance', 1),
  ('van', '/src/assets/images/fleet_passenger_van_1796136051249.jpg', '14-Seater Sprinter Van', 'فان سبرنتر 14 راكباً', 'Up to 14 Passengers · High Roof', 'حتى 14 راكباً · سقف مرتفع', 'Spacious reclining seats and dual A/C for corporate teams and airport groups.', 'مقاعد مريحة وتكييف مزدوج لفرق العمل والمجموعات من المطارات.', 'GMG Transport LLC 14-seater metallic navy passenger van at Sharjah airport terminal', 2),
  ('minibus', '/src/assets/images/fleet_coaster_minibus_1796136051737.jpg', '30-Seater Coaster Minibus', 'حافلة كوستر 30 راكباً', 'Up to 30 Passengers · Staff & Events', 'حتى 30 راكباً · موظفين وفعاليات', 'Reliable daily staff transport, exhibition shuttles, and inter-Emirate group rides.', 'مناسبة لنقل الموظفين اليومي والمعارض والرحلات بين الإمارات.', 'GMG Transport LLC 30-seater navy and white Coaster minibus at a UAE corporate campus', 3),
  ('coach', '/src/assets/images/fleet_luxury_coach_1796136052592.jpg', '50-Seater Luxury Coach', 'حافلة سياحية فاخرة 50 راكباً', 'Up to 50 Passengers · Touring Class', 'حتى 50 راكباً · فئة سياحية', 'Full-size air-conditioned touring coach for delegations, conferences, and UAE tours.', 'حافلة مكيفة كاملة الحجم للوفود والمؤتمرات والجولات السياحية في الإمارات.', 'GMG Transport LLC 50-seater luxury navy and gold touring coach on a UAE boulevard', 4)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public_drivers (driver_code, name_en, name_ar, exp_years, languages_en, languages_ar, bio_en, bio_ar, accent_hue, sort_order) VALUES
  ('D1', 'Driver 1', 'السائق 1', 12, 'English, Arabic, Hindi', 'الإنجليزية، العربية، الهندية', 'Senior UAE highway & airport chauffeur specializing in VIP transfers.', 'سائق أول متخصص في طرق الإمارات والنقل التنفيذي والمطارات.', '#16355B', 1),
  ('D2', 'Driver 2', 'السائق 2', 11, 'English, Urdu, Arabic', 'الإنجليزية، الأردية، العربية', 'Dedicated corporate staff shuttle specialist across Sharjah & Dubai.', 'متخصص في نقل الموظفين للشركات بين الشارقة ودبي.', '#1B3F6B', 2),
  ('D3', 'Driver 3', 'السائق 3', 10, 'English, Arabic', 'الإنجليزية، العربية', 'Punctual inter-Emirate minibus operator with spotless safety record.', 'سائق حافلات متوسطة بين الإمارات بسجل أمان متميز.', '#132D4E', 3),
  ('D4', 'Driver 4', 'السائق 4', 10, 'English, Hindi, Malayalam', 'الإنجليزية، الهندية، المالايالامية', 'Experienced hotel & city tour driver known for warm guest hospitality.', 'سائق جولات سياحية وفندقية يتميز بالضيافة والالتزام.', '#1F487A', 4),
  ('D5', 'Driver 5', 'السائق 5', 9, 'English, Arabic, Tagalog', 'الإنجليزية، العربية، التاغالوغية', 'Executive van specialist covering Abu Dhabi, Dubai, and Sharjah routes.', 'متخصص في سيارات الفان التنفيذية لخطوط أبوظبي ودبي والشارقة.', '#16355B', 5),
  ('D6', 'Driver 6', 'السائق 6', 11, 'English, Hindi, Punjabi', 'الإنجليزية، الهندية، البنجابية', 'Long-distance coach captain experienced in group events and delegations.', 'قائد حافلات سياحية للرحلات الجماعية والوفود والمؤتمرات.', '#1B3F6B', 6),
  ('D7', 'Driver 7', 'السائق 7', 8, 'English, Arabic', 'الإنجليزية، العربية', 'Early-morning airport arrival and family transfer coordinator.', 'منسق رحلات استقبال المطار والانتقالات العائلية المبكرة.', '#132D4E', 7),
  ('D8', 'Driver 8', 'السائق 8', 10, 'English, Urdu, Hindi', 'الإنجليزية، الأردية، الهندية', 'Calm, defensive-driving certified specialist for daily commuter routes.', 'معتمد في القيادة الدفاعية للرحلات اليومية المنظمة.', '#1F487A', 8),
  ('D9', 'Driver 9', 'السائق 9', 9, 'English, Arabic, Hindi', 'الإنجليزية، العربية، الهندية', 'Smooth city-to-city SUV chauffeur trusted by business executives.', 'سائق سيارات الدفع الرباعي التنفيذية لرجال الأعمال.', '#16355B', 9),
  ('D10', 'Driver 10', 'السائق 10', 12, 'English, Arabic', 'الإنجليزية، العربية', 'Veteran 50-seater coach driver covering all seven UAE Emirates.', 'سائق حافلات 50 راكباً بخبرة واسعة في جميع إمارات الدولة.', '#1B3F6B', 10),
  ('D11', 'Driver 11', 'السائق 11', 8, 'English, Tamil, Hindi', 'الإنجليزية، التاميلية، الهندية', 'Detail-focused school, hotel, and corporate campus shuttle operator.', 'سائق نقل منتظم للفنادق والمجمعات والمؤسسات.', '#132D4E', 11),
  ('D12', 'Driver 12', 'السائق 12', 10, 'English, Arabic, Urdu', 'الإنجليزية، العربية، الأردية', 'On-call 24/7 dispatch driver trained in UAE safety & hospitality.', 'سائق مناوبات متاح على مدار الساعة بمعايير السلامة والضيافة.', '#1F487A', 12)
ON CONFLICT (driver_code) DO NOTHING;

INSERT INTO customer_reviews (review_slug, reviewer_name, role_en, role_ar, quote_en, quote_ar, rating, sort_order) VALUES
  ('tariq-al-mansoori', 'Tariq Al-Mansoori', 'Operations Coordinator · Hospitality Group, Sharjah', 'منسق عمليات · مجموعة ضيافة، الشارقة', 'GMG Transport LLC has handled our airport and hotel guest transfers since 2023. Every van arrives 15 minutes early, spotless, and with courteous drivers.', 'تتولى شركة GMG للنقليات توصيل ضيوفنا من المطار والفنادق منذ عام 2023. تصل كل مركبة قبل الموعد بربع ساعة وبسائقين محترفين.', 5, 1),
  ('nadia-haddad', 'Nadia Haddad', 'HR & Admin Manager · Corporate Services, Dubai', 'مديرة الموارد البشرية والشؤون الإدارية · دبي', 'Transparent monthly pricing and zero missed staff pickups. Having a dedicated dispatch contact on WhatsApp makes scheduling effortless for our team.', 'أسعار شهرية واضحة والتزام تام بمواعيد نقل الموظفين. وجود تواصل مباشر عبر واتساب يسهل تنسيق الرحلات اليومية.', 5, 2),
  ('rajesh-nair', 'Rajesh Nair', 'Event Logistics Lead · Trade Exhibitions, UAE', 'مسؤول لوجستيات الفعاليات · معارض تجارية، الإمارات', 'We booked three 30-seater minibuses and an executive SUV for a five-day delegation. Smooth coordination from pickup to final drop-off.', 'حجزنا ثلاث حافلات 30 راكباً وسيارة دفع رباعي تنفيذية لوفد لمدة خمسة أيام، وكان التنسيق سلساً من الاستقبال حتى المغادرة.', 5, 3)
ON CONFLICT (review_slug) DO NOTHING;

INSERT INTO faq_items (faq_key, question_en, answer_en, category, sort_order) VALUES
  ('advance-booking', 'How far in advance should I book an airport or city transfer in the UAE?', 'We recommend booking at least 4–6 hours ahead for standard Dubai and Sharjah pickups, or 24 hours in advance for early-morning airport arrivals, VIP coaches, and multi-vehicle corporate events. For urgent same-day dispatch, message our WhatsApp desk directly.', 'Booking', 1),
  ('airports-emirates-coverage', 'Which UAE airports and emirates does GMG Transport LLC cover?', 'Our licensed chauffeurs serve Dubai International (DXB), Al Maktoum International (DWC), Zayed International Abu Dhabi (AUH), and Sharjah International (SHJ), as well as inter-emirate transfers across Dubai, Sharjah, Abu Dhabi, Ajman, UAQ, Ras Al Khaimah, and Fujairah.', 'Coverage', 2),
  ('driver-licensing', 'Are your drivers experienced and professionally licensed?', 'Yes. GMG Transport LLC operates with a dedicated team of 12 full-time UAE-licensed drivers, clean modern vehicles, regular safety inspections, and commercial transport insurance.', 'Safety', 3),
  ('flight-tracking', 'Do you track incoming flights for airport pickups?', 'Yes. Share your flight number when booking and our dispatch team monitors landing times so your driver adjusts pickup timing if your flight arrives early or is delayed.', 'Airports', 4),
  ('hourly-full-day-packages', 'Can I book a vehicle with a driver on an hourly or full-day basis?', 'Yes. We offer flexible hourly and full-day chauffeur packages for corporate roadshows, hotel excursions, family sightseeing, and conference shuttles.', 'Booking', 5),
  ('modify-or-cancel', 'How do I modify or cancel an existing reservation?', 'Contact our dispatch team via phone or WhatsApp with your booking reference. Free modifications or cancellations apply within the notice window stated in our Cancellation Policy.', 'Policies', 6)
ON CONFLICT (faq_key) DO NOTHING;

INSERT INTO company_licenses (code, title_en, title_ar, detail_en, detail_ar, sort_order) VALUES
  ('UAE-DED-2022', 'UAE Commercial Trade License', 'الرخصة التجارية الإماراتية', 'GMG TRANSPORT LLC · Established 2022 · Passenger Transport by Rented Vehicles & Buses', 'شركة GMG للنقليات ذ.م.م · تأسست 2022 · نشاط نقل الركاب بالمركبات والحافلات', 1),
  ('RTA / SRTA', 'UAE Road & Transport Authority Permits', 'تصاريح هيئات الطرق والمواصلات', 'Active vehicle operating permits for inter-Emirate passenger transfers and tourism charters.', 'تصاريح تشغيل سارية لنقل الركاب بين الإمارات والرحلات السياحية.', 2),
  ('COMPREHENSIVE', 'Passenger & Third-Party Fleet Insurance', 'تأمين شامل للأسطول والركاب', 'Every SUV, van, minibus, and luxury coach carries full passenger liability coverage.', 'تغطية تأمينية شاملة لكل مركبة ولكافة الركاب طوال مسار الرحلة.', 3)
ON CONFLICT (code) DO NOTHING;

-- ============================================================================
-- PORTAL DATA TABLES (Admin, Driver & Customer Portals)
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  source_id INTEGER UNIQUE,
  uid TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  company_name TEXT,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'customer',
  status TEXT NOT NULL DEFAULT 'active',
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  otp_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  totp_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS drivers (
  id SERIAL PRIMARY KEY,
  source_id INTEGER UNIQUE,
  user_email TEXT,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  assigned_truck_unit_code TEXT,
  status TEXT NOT NULL DEFAULT 'Available',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS drivers_profile (
  id SERIAL PRIMARY KEY,
  source_id INTEGER UNIQUE,
  driver_email TEXT NOT NULL UNIQUE,
  license_number TEXT NOT NULL UNIQUE,
  vehicle_type TEXT NOT NULL,
  vehicle_number TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trips (
  id SERIAL PRIMARY KEY,
  source_id INTEGER UNIQUE,
  trip_ref TEXT NOT NULL UNIQUE,
  booking_ref TEXT,
  driver_email TEXT,
  fleet_unit_code TEXT,
  customer_name TEXT NOT NULL,
  pickup_location TEXT NOT NULL,
  pickup_lat DOUBLE PRECISION,
  pickup_lng DOUBLE PRECISION,
  delivery_location TEXT NOT NULL,
  delivery_lat DOUBLE PRECISION,
  delivery_lng DOUBLE PRECISION,
  container_size TEXT NOT NULL,
  container_number TEXT,
  scheduled_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Assigned',
  pod_photo_path TEXT,
  pod_notes TEXT,
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS quotations (
  id SERIAL PRIMARY KEY,
  source_id INTEGER UNIQUE,
  quote_number TEXT NOT NULL UNIQUE,
  booking_ref TEXT,
  customer_name TEXT NOT NULL,
  company_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_phone TEXT,
  pickup_location TEXT NOT NULL,
  delivery_location TEXT NOT NULL,
  service_description TEXT NOT NULL,
  base_charge_aed DOUBLE PRECISION NOT NULL,
  additional_charges_aed DOUBLE PRECISION NOT NULL DEFAULT 0,
  vat_applicable BOOLEAN NOT NULL DEFAULT TRUE,
  vat_rate_percent DOUBLE PRECISION NOT NULL DEFAULT 5,
  vat_amount_aed DOUBLE PRECISION NOT NULL,
  total_amount_aed DOUBLE PRECISION NOT NULL,
  valid_until TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Draft',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS invoices (
  id SERIAL PRIMARY KEY,
  source_id INTEGER UNIQUE,
  invoice_number TEXT NOT NULL UNIQUE,
  quote_number TEXT,
  booking_ref TEXT,
  customer_name TEXT NOT NULL,
  company_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  pickup_location TEXT NOT NULL,
  delivery_location TEXT NOT NULL,
  service_description TEXT NOT NULL,
  subtotal_aed DOUBLE PRECISION NOT NULL,
  vat_amount_aed DOUBLE PRECISION NOT NULL,
  total_amount_aed DOUBLE PRECISION NOT NULL,
  paid_amount_aed DOUBLE PRECISION NOT NULL DEFAULT 0,
  due_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Unpaid',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payments (
  id SERIAL PRIMARY KEY,
  source_id INTEGER NOT NULL UNIQUE,
  invoice_number TEXT,
  amount_aed DOUBLE PRECISION NOT NULL,
  payment_method TEXT NOT NULL,
  reference_no TEXT,
  payment_date TEXT NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS expenses (
  id SERIAL PRIMARY KEY,
  source_id INTEGER NOT NULL UNIQUE,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  amount_aed DOUBLE PRECISION NOT NULL,
  expense_date TEXT NOT NULL,
  fleet_unit_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS customer_documents (
  id SERIAL PRIMARY KEY,
  source_id INTEGER UNIQUE,
  doc_uid TEXT NOT NULL UNIQUE,
  customer_email TEXT NOT NULL,
  booking_ref TEXT,
  trip_ref TEXT,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  folder TEXT NOT NULL DEFAULT 'General',
  original_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size_bytes INTEGER NOT NULL,
  storage_provider TEXT NOT NULL DEFAULT 'vault',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS booking_alerts (
  id SERIAL PRIMARY KEY,
  source_id INTEGER NOT NULL UNIQUE,
  booking_ref TEXT NOT NULL,
  email TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  last_notified_status TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  source_id INTEGER NOT NULL UNIQUE,
  actor_email TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  details TEXT,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- PERMISSIONS, COLUMN SAFETY & RLS FOR SUPABASE SERVICE ROLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.fleet (
  id SERIAL PRIMARY KEY,
  unit_code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  truck_type TEXT NOT NULL,
  container_capacity TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Available',
  image_url TEXT NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.site_content (
  id SERIAL PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.settings (
  id SERIAL PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.bookings (
  id SERIAL PRIMARY KEY,
  source_id INTEGER,
  booking_ref TEXT NOT NULL UNIQUE,
  customer_email TEXT,
  customer_name TEXT NOT NULL,
  company_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  pickup_location TEXT NOT NULL,
  pickup_lat DOUBLE PRECISION,
  pickup_lng DOUBLE PRECISION,
  delivery_location TEXT NOT NULL,
  delivery_lat DOUBLE PRECISION,
  delivery_lng DOUBLE PRECISION,
  estimated_distance_km DOUBLE PRECISION,
  estimated_duration_min INTEGER,
  container_size TEXT NOT NULL,
  truck_type TEXT NOT NULL,
  loading_date TEXT NOT NULL,
  additional_instructions TEXT,
  document_name TEXT,
  status TEXT NOT NULL DEFAULT 'Pending Review',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.enquiries (
  id SERIAL PRIMARY KEY,
  source_id INTEGER,
  enquiry_type TEXT NOT NULL,
  name TEXT NOT NULL,
  company_name TEXT,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  service_type TEXT,
  pickup_location TEXT,
  delivery_location TEXT,
  container_size TEXT,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'New',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE IF EXISTS public.bookings
  ADD COLUMN IF NOT EXISTS source_id INTEGER,
  ADD COLUMN IF NOT EXISTS booking_ref TEXT,
  ADD COLUMN IF NOT EXISTS customer_email TEXT,
  ADD COLUMN IF NOT EXISTS customer_name TEXT,
  ADD COLUMN IF NOT EXISTS company_name TEXT,
  ADD COLUMN IF NOT EXISTS email TEXT,
  ADD COLUMN IF NOT EXISTS phone TEXT,
  ADD COLUMN IF NOT EXISTS pickup_location TEXT,
  ADD COLUMN IF NOT EXISTS pickup_lat DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS pickup_lng DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS delivery_location TEXT,
  ADD COLUMN IF NOT EXISTS delivery_lat DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS delivery_lng DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS estimated_distance_km DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS estimated_duration_min INTEGER,
  ADD COLUMN IF NOT EXISTS container_size TEXT,
  ADD COLUMN IF NOT EXISTS truck_type TEXT,
  ADD COLUMN IF NOT EXISTS loading_date TEXT,
  ADD COLUMN IF NOT EXISTS additional_instructions TEXT,
  ADD COLUMN IF NOT EXISTS document_name TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'Pending Review',
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_booking_ref_unique ON public.bookings (booking_ref);

ALTER TABLE IF EXISTS public.enquiries
  ADD COLUMN IF NOT EXISTS source_id INTEGER,
  ADD COLUMN IF NOT EXISTS enquiry_type TEXT,
  ADD COLUMN IF NOT EXISTS name TEXT,
  ADD COLUMN IF NOT EXISTS company_name TEXT,
  ADD COLUMN IF NOT EXISTS email TEXT,
  ADD COLUMN IF NOT EXISTS phone TEXT,
  ADD COLUMN IF NOT EXISTS service_type TEXT,
  ADD COLUMN IF NOT EXISTS pickup_location TEXT,
  ADD COLUMN IF NOT EXISTS delivery_location TEXT,
  ADD COLUMN IF NOT EXISTS container_size TEXT,
  ADD COLUMN IF NOT EXISTS message TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'New';

CREATE UNIQUE INDEX IF NOT EXISTS idx_enquiries_source_id_unique ON public.enquiries (source_id);

ALTER TABLE IF EXISTS public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.drivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.drivers_profile ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.quotations ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.enquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.customer_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.booking_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.site_content ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.fleet ENABLE ROW LEVEL SECURITY;

-- Restrict direct client/authenticated Supabase access strictly to the single verified account owner
REVOKE ALL ON TABLE
  public.users,
  public.drivers,
  public.drivers_profile,
  public.bookings,
  public.trips,
  public.quotations,
  public.invoices,
  public.payments,
  public.expenses,
  public.enquiries,
  public.customer_documents,
  public.booking_alerts,
  public.audit_logs,
  public.settings
FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'users', 'drivers', 'drivers_profile', 'bookings', 'trips',
    'quotations', 'invoices', 'payments', 'expenses', 'enquiries',
    'customer_documents', 'booking_alerts', 'audit_logs', 'settings'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS owner_only_admin_access ON public.%I', tbl);
    EXECUTE format(
      'CREATE POLICY owner_only_admin_access ON public.%I FOR ALL TO authenticated ' ||
      'USING (lower(COALESCE(auth.jwt() ->> ''email'', '''')) = ''karansinghgmtpt@gmail.com'' AND COALESCE((auth.jwt() ->> ''email_verified'')::boolean, false) = true) ' ||
      'WITH CHECK (lower(COALESCE(auth.jwt() ->> ''email'', '''')) = ''karansinghgmtpt@gmail.com'' AND COALESCE((auth.jwt() ->> ''email_verified'')::boolean, false) = true)',
      tbl
    );
  END LOOP;
END $$;

GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO service_role;

NOTIFY pgrst, 'reload schema';


