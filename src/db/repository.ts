import { and, asc, desc, eq, gt, lt, ne, sql } from 'drizzle-orm';
import crypto from 'crypto';
import { db } from './index.ts';
import { hashPassword } from '../lib/security.ts';
import { syncAuditLogToSupabase, syncUserToSupabase } from '../lib/supabaseSync.ts';
import {
  adminOtps,
  auditLogs,
  authLockouts,
  bookingAlerts,
  bookings,
  companyLicenses,
  customerDocuments,
  customerReviews,
  drivers,
  driversProfile,
  enquiries,
  expenses,
  faqItems,
  fleet,
  invoices,
  passengerFleet,
  passwordResets,
  payments,
  publicDrivers,
  quotations,
  settings,
  siteContent,
  trips,
  users,
  webauthnCredentials,
} from './schema.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureInitialSeed(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      try {
        const existingFleet = await db.select({ id: fleet.id }).from(fleet).limit(1);
        if (existingFleet.length === 0) {
          await db.insert(fleet).values([
            {
              unitCode: 'GMG-UNIT-01',
              title: '40ft Container Prime Mover & Skeletal Chassis',
              truckType: '40ft Container Truck',
              containerCapacity: '40ft / 20ft',
              status: 'Available',
              imageUrl: '/src/assets/images/fleet_container_chassis_1795545268962.jpg',
              notes: 'Port-to-warehouse intermodal haulage unit',
            },
            {
              unitCode: 'GMG-UNIT-02',
              title: '40ft Container Prime Mover & Skeletal Chassis',
              truckType: '40ft Container Truck',
              containerCapacity: '40ft / 20ft',
              status: 'Available',
              imageUrl: '/src/assets/images/hero_dubai_container_truck_1795545269245.jpg',
              notes: 'Jebel Ali & KIZAD corridor operations',
            },
            {
              unitCode: 'GMG-UNIT-03',
              title: '40ft Container Prime Mover & Skeletal Chassis',
              truckType: '40ft Container Truck',
              containerCapacity: '40ft / 20ft',
              status: 'Available',
              imageUrl: '/src/assets/images/fleet_container_chassis_1795545268962.jpg',
              notes: 'Long-haul Emirates inter-city container unit',
            },
            {
              unitCode: 'GMG-UNIT-04',
              title: '20ft Container Transport Truck',
              truckType: '20ft Container Truck',
              containerCapacity: '20ft',
              status: 'Available',
              imageUrl: '/src/assets/images/service_port_jebel_ali_1795545267662.jpg',
              notes: 'High-turnaround 20ft port & empty shifting unit',
            },
            {
              unitCode: 'GMG-UNIT-05',
              title: '20ft Container Transport Truck',
              truckType: '20ft Container Truck',
              containerCapacity: '20ft',
              status: 'Available',
              imageUrl: '/src/assets/images/service_port_jebel_ali_1795545267662.jpg',
              notes: 'Dubai & Sharjah industrial park container unit',
            },
            {
              unitCode: 'GMG-UNIT-06',
              title: '20ft Container Transport Truck',
              truckType: '20ft Container Truck',
              containerCapacity: '20ft',
              status: 'Available',
              imageUrl: '/src/assets/images/fleet_container_chassis_1795545268962.jpg',
              notes: 'Warehouse-to-warehouse 20ft dedicated unit',
            },
            {
              unitCode: 'GMG-UNIT-07',
              title: '40ft Flatbed Semi-Trailer Truck',
              truckType: 'Flatbed Trailer',
              containerCapacity: '20ft / 40ft / Open Cargo',
              status: 'Available',
              imageUrl: '/src/assets/images/service_flatbed_industrial_1795545269312.jpg',
              notes: 'Steel, machinery & oversized commercial cargo',
            },
            {
              unitCode: 'GMG-UNIT-08',
              title: '40ft Flatbed Semi-Trailer Truck',
              truckType: 'Flatbed Trailer',
              containerCapacity: '20ft / 40ft / Open Cargo',
              status: 'Available',
              imageUrl: '/src/assets/images/service_flatbed_industrial_1795545269312.jpg',
              notes: 'Industrial material & Mussafah corridor transport',
            },
            {
              unitCode: 'GMG-UNIT-09',
              title: 'Heavy Prime Mover & Multi-Axle Chassis',
              truckType: '40ft Container Truck',
              containerCapacity: '20ft / 40ft',
              status: 'Available',
              imageUrl: '/src/assets/images/about_warehouse_logistics_1795545270625.jpg',
              notes: 'Heavy container & commercial freight unit',
            },
          ]);
        }

        const defaultSettings = [
          { key: 'company_name', value: 'GMG TRANSPORT LLC' },
          { key: 'established_year', value: '2022' },
          { key: 'vat_enabled', value: 'true' },
          { key: 'vat_rate_percent', value: '5' },
          { key: 'currency', value: 'AED' },
          { key: 'trn_number', value: 'Configure TRN in Settings' },
          { key: 'invoice_prefix', value: 'GMG-INV' },
          { key: 'quote_prefix', value: 'GMG-QT' },
          { key: 'admin_notification_email', value: process.env.OWNER_EMAIL || 'karansinghgmtpt@gmail.com' },
          { key: 'whatsapp_number', value: process.env.WHATSAPP_NUMBER || '971500000000' },
          { key: 'office_location', value: 'Dubai, United Arab Emirates' },
        ];
        for (const item of defaultSettings) {
          await db
            .insert(settings)
            .values(item)
            .onConflictDoNothing({ target: settings.key });
        }

        const defaultContent = [
          {
            key: 'hero_headline',
            title: 'Hero Headline',
            value: 'MOVING DUBAI. CONNECTING BUSINESSES.',
          },
          {
            key: 'hero_subtitle',
            title: 'Hero Subtitle',
            value: 'Your Reliable Transportation Partner Across the UAE.',
          },
          {
            key: 'secondary_tagline',
            title: 'Secondary Tagline',
            value: 'YOUR TRUSTED LOGISTICS PARTNER.',
          },
          {
            key: 'about_intro',
            title: 'About Introduction',
            value:
              'Established in 2022 in the United Arab Emirates, GMG TRANSPORT LLC provides dependable container haulage, port-to-warehouse freight movement, and flatbed cargo transport across all seven Emirates.',
          },
          {
            key: 'contact_phone',
            title: 'Operations Phone',
            value: '+971 50 000 0000',
          },
          {
            key: 'contact_email',
            title: 'Operations Email',
            value: 'operations@gmgtransport.ae',
          },
          {
            key: 'office_address',
            title: 'Office Address',
            value: 'Dubai, United Arab Emirates (Operations across Jebel Ali, KIZAD & Mussafah)',
          },
          {
            key: 'sharjah_hub_address',
            title: 'Sharjah Operations Hub (EN)',
            value: 'Sharjah Industrial Area 12, UAE (Serving Dubai & All 7 Emirates)',
          },
          {
            key: 'sharjah_hub_address_ar',
            title: 'Sharjah Operations Hub (AR)',
            value: 'المنطقة الصناعية 12، الشارقة، الإمارات العربية المتحدة',
          },
          {
            key: 'working_hours_en',
            title: 'Working Hours (EN)',
            value: 'Trip Dispatch: Open 24/7 · Office Desk: Mon–Sun 08:00 AM – 08:00 PM GST',
          },
          {
            key: 'working_hours_ar',
            title: 'Working Hours (AR)',
            value: 'عمليات النقل والتنسيق: يومياً 24 ساعة · المكتب: 08:00 ص – 08:00 م',
          },
        ];
        for (const item of defaultContent) {
          await db
            .insert(siteContent)
            .values(item)
            .onConflictDoNothing({ target: siteContent.key });
        }

        const defaultPassengerFleet = [
          {
            slug: 'suv',
            imageUrl: '/src/assets/images/fleet_executive_suv_1796136050614.jpg',
            nameEn: 'Executive Luxury SUV',
            nameAr: 'سيارة دفع رباعي تنفيذية',
            capacityEn: 'Up to 6 Passengers · 5 Bags',
            capacityAr: 'حتى 6 ركاب · 5 حقائب',
            descEn: 'Ideal for airport arrivals, executive meetings, and private UAE family transfers.',
            descAr: 'مثالية لاستقبال المطار واجتماعات الأعمال والنقل العائلي الخاص.',
            altText: 'GMG Transport LLC dark navy executive passenger SUV at a UAE hotel entrance',
            sortOrder: 1,
          },
          {
            slug: 'van',
            imageUrl: '/src/assets/images/fleet_passenger_van_1796136051249.jpg',
            nameEn: '14-Seater Sprinter Van',
            nameAr: 'فان سبرنتر 14 راكباً',
            capacityEn: 'Up to 14 Passengers · High Roof',
            capacityAr: 'حتى 14 راكباً · سقف مرتفع',
            descEn: 'Spacious reclining seats and dual A/C for corporate teams and airport groups.',
            descAr: 'مقاعد مريحة وتكييف مزدوج لفرق العمل والمجموعات من المطارات.',
            altText: 'GMG Transport LLC 14-seater metallic navy passenger van at Sharjah airport terminal',
            sortOrder: 2,
          },
          {
            slug: 'minibus',
            imageUrl: '/src/assets/images/fleet_coaster_minibus_1796136051737.jpg',
            nameEn: '30-Seater Coaster Minibus',
            nameAr: 'حافلة كوستر 30 راكباً',
            capacityEn: 'Up to 30 Passengers · Staff & Events',
            capacityAr: 'حتى 30 راكباً · موظفين وفعاليات',
            descEn: 'Reliable daily staff transport, exhibition shuttles, and inter-Emirate group rides.',
            descAr: 'مناسبة لنقل الموظفين اليومي والمعارض والرحلات بين الإمارات.',
            altText: 'GMG Transport LLC 30-seater navy and white Coaster minibus at a UAE corporate campus',
            sortOrder: 3,
          },
          {
            slug: 'coach',
            imageUrl: '/src/assets/images/fleet_luxury_coach_1796136052592.jpg',
            nameEn: '50-Seater Luxury Coach',
            nameAr: 'حافلة سياحية فاخرة 50 راكباً',
            capacityEn: 'Up to 50 Passengers · Touring Class',
            capacityAr: 'حتى 50 راكباً · فئة سياحية',
            descEn: 'Full-size air-conditioned touring coach for delegations, conferences, and UAE tours.',
            descAr: 'حافلة مكيفة كاملة الحجم للوفود والمؤتمرات والجولات السياحية في الإمارات.',
            altText: 'GMG Transport LLC 50-seater luxury navy and gold touring coach on a UAE boulevard',
            sortOrder: 4,
          },
        ];
        for (const item of defaultPassengerFleet) {
          await db
            .insert(passengerFleet)
            .values(item)
            .onConflictDoNothing({ target: passengerFleet.slug });
        }

        const defaultPublicDrivers = [
          {
            driverCode: 'D1',
            nameEn: 'Driver 1',
            nameAr: 'السائق 1',
            expYears: 12,
            languagesEn: 'English, Arabic, Hindi',
            languagesAr: 'الإنجليزية، العربية، الهندية',
            bioEn: 'Senior UAE highway & airport chauffeur specializing in VIP transfers.',
            bioAr: 'سائق أول متخصص في طرق الإمارات والنقل التنفيذي والمطارات.',
            accentHue: '#16355B',
            sortOrder: 1,
          },
          {
            driverCode: 'D2',
            nameEn: 'Driver 2',
            nameAr: 'السائق 2',
            expYears: 11,
            languagesEn: 'English, Urdu, Arabic',
            languagesAr: 'الإنجليزية، الأردية، العربية',
            bioEn: 'Dedicated corporate staff shuttle specialist across Sharjah & Dubai.',
            bioAr: 'متخصص في نقل الموظفين للشركات بين الشارقة ودبي.',
            accentHue: '#1B3F6B',
            sortOrder: 2,
          },
          {
            driverCode: 'D3',
            nameEn: 'Driver 3',
            nameAr: 'السائق 3',
            expYears: 10,
            languagesEn: 'English, Arabic',
            languagesAr: 'الإنجليزية، العربية',
            bioEn: 'Punctual inter-Emirate minibus operator with spotless safety record.',
            bioAr: 'سائق حافلات متوسطة بين الإمارات بسجل أمان متميز.',
            accentHue: '#132D4E',
            sortOrder: 3,
          },
          {
            driverCode: 'D4',
            nameEn: 'Driver 4',
            nameAr: 'السائق 4',
            expYears: 10,
            languagesEn: 'English, Hindi, Malayalam',
            languagesAr: 'الإنجليزية، الهندية، المالايالامية',
            bioEn: 'Experienced hotel & city tour driver known for warm guest hospitality.',
            bioAr: 'سائق جولات سياحية وفندقية يتميز بالضيافة والالتزام.',
            accentHue: '#1F487A',
            sortOrder: 4,
          },
          {
            driverCode: 'D5',
            nameEn: 'Driver 5',
            nameAr: 'السائق 5',
            expYears: 9,
            languagesEn: 'English, Arabic, Tagalog',
            languagesAr: 'الإنجليزية، العربية، التاغالوغية',
            bioEn: 'Executive van specialist covering Abu Dhabi, Dubai, and Sharjah routes.',
            bioAr: 'متخصص في سيارات الفان التنفيذية لخطوط أبوظبي ودبي والشارقة.',
            accentHue: '#16355B',
            sortOrder: 5,
          },
          {
            driverCode: 'D6',
            nameEn: 'Driver 6',
            nameAr: 'السائق 6',
            expYears: 11,
            languagesEn: 'English, Hindi, Punjabi',
            languagesAr: 'الإنجليزية، الهندية، البنجابية',
            bioEn: 'Long-distance coach captain experienced in group events and delegations.',
            bioAr: 'قائد حافلات سياحية للرحلات الجماعية والوفود والمؤتمرات.',
            accentHue: '#1B3F6B',
            sortOrder: 6,
          },
          {
            driverCode: 'D7',
            nameEn: 'Driver 7',
            nameAr: 'السائق 7',
            expYears: 8,
            languagesEn: 'English, Arabic',
            languagesAr: 'الإنجليزية، العربية',
            bioEn: 'Early-morning airport arrival and family transfer coordinator.',
            bioAr: 'منسق رحلات استقبال المطار والانتقالات العائلية المبكرة.',
            accentHue: '#132D4E',
            sortOrder: 7,
          },
          {
            driverCode: 'D8',
            nameEn: 'Driver 8',
            nameAr: 'السائق 8',
            expYears: 10,
            languagesEn: 'English, Urdu, Hindi',
            languagesAr: 'الإنجليزية، الأردية، الهندية',
            bioEn: 'Calm, defensive-driving certified specialist for daily commuter routes.',
            bioAr: 'معتمد في القيادة الدفاعية للرحلات اليومية المنظمة.',
            accentHue: '#1F487A',
            sortOrder: 8,
          },
          {
            driverCode: 'D9',
            nameEn: 'Driver 9',
            nameAr: 'السائق 9',
            expYears: 9,
            languagesEn: 'English, Arabic, Hindi',
            languagesAr: 'الإنجليزية، العربية، الهندية',
            bioEn: 'Smooth city-to-city SUV chauffeur trusted by business executives.',
            bioAr: 'سائق سيارات الدفع الرباعي التنفيذية لرجال الأعمال.',
            accentHue: '#16355B',
            sortOrder: 9,
          },
          {
            driverCode: 'D10',
            nameEn: 'Driver 10',
            nameAr: 'السائق 10',
            expYears: 12,
            languagesEn: 'English, Arabic',
            languagesAr: 'الإنجليزية، العربية',
            bioEn: 'Veteran 50-seater coach driver covering all seven UAE Emirates.',
            bioAr: 'سائق حافلات 50 راكباً بخبرة واسعة في جميع إمارات الدولة.',
            accentHue: '#1B3F6B',
            sortOrder: 10,
          },
          {
            driverCode: 'D11',
            nameEn: 'Driver 11',
            nameAr: 'السائق 11',
            expYears: 8,
            languagesEn: 'English, Tamil, Hindi',
            languagesAr: 'الإنجليزية، التاميلية، الهندية',
            bioEn: 'Detail-focused school, hotel, and corporate campus shuttle operator.',
            bioAr: 'سائق نقل منتظم للفنادق والمجمعات والمؤسسات.',
            accentHue: '#132D4E',
            sortOrder: 11,
          },
          {
            driverCode: 'D12',
            nameEn: 'Driver 12',
            nameAr: 'السائق 12',
            expYears: 10,
            languagesEn: 'English, Arabic, Urdu',
            languagesAr: 'الإنجليزية، العربية، الأردية',
            bioEn: 'On-call 24/7 dispatch driver trained in UAE safety & hospitality.',
            bioAr: 'سائق مناوبات متاح على مدار الساعة بمعايير السلامة والضيافة.',
            accentHue: '#1F487A',
            sortOrder: 12,
          },
        ];
        for (const item of defaultPublicDrivers) {
          await db
            .insert(publicDrivers)
            .values(item)
            .onConflictDoNothing({ target: publicDrivers.driverCode });
        }

        const defaultReviews = [
          {
            reviewSlug: 'tariq-al-mansoori',
            reviewerName: 'Tariq Al-Mansoori',
            roleEn: 'Operations Coordinator · Hospitality Group, Sharjah',
            roleAr: 'منسق عمليات · مجموعة ضيافة، الشارقة',
            quoteEn:
              'GMG Transport LLC has handled our airport and hotel guest transfers since 2023. Every van arrives 15 minutes early, spotless, and with courteous drivers.',
            quoteAr:
              'تتولى شركة GMG للنقليات توصيل ضيوفنا من المطار والفنادق منذ عام 2023. تصل كل مركبة قبل الموعد بربع ساعة وبسائقين محترفين.',
            rating: 5,
            sortOrder: 1,
          },
          {
            reviewSlug: 'nadia-haddad',
            reviewerName: 'Nadia Haddad',
            roleEn: 'HR & Admin Manager · Corporate Services, Dubai',
            roleAr: 'مديرة الموارد البشرية والشؤون الإدارية · دبي',
            quoteEn:
              'Transparent monthly pricing and zero missed staff pickups. Having a dedicated dispatch contact on WhatsApp makes scheduling effortless for our team.',
            quoteAr:
              'أسعار شهرية واضحة والتزام تام بمواعيد نقل الموظفين. وجود تواصل مباشر عبر واتساب يسهل تنسيق الرحلات اليومية.',
            rating: 5,
            sortOrder: 2,
          },
          {
            reviewSlug: 'rajesh-nair',
            reviewerName: 'Rajesh Nair',
            roleEn: 'Event Logistics Lead · Trade Exhibitions, UAE',
            roleAr: 'مسؤول لوجستيات الفعاليات · معارض تجارية، الإمارات',
            quoteEn:
              'We booked three 30-seater minibuses and an executive SUV for a five-day delegation. Smooth coordination from pickup to final drop-off.',
            quoteAr:
              'حجزنا ثلاث حافلات 30 راكباً وسيارة دفع رباعي تنفيذية لوفد لمدة خمسة أيام، وكان التنسيق سلساً من الاستقبال حتى المغادرة.',
            rating: 5,
            sortOrder: 3,
          },
        ];
        for (const item of defaultReviews) {
          await db
            .insert(customerReviews)
            .values(item)
            .onConflictDoNothing({ target: customerReviews.reviewSlug });
        }

        const defaultFaqs = [
          {
            faqKey: 'advance-booking',
            questionEn: 'How far in advance should I book an airport or city transfer in the UAE?',
            answerEn:
              'We recommend booking at least 4–6 hours ahead for standard Dubai and Sharjah pickups, or 24 hours in advance for early-morning airport arrivals, VIP coaches, and multi-vehicle corporate events. For urgent same-day dispatch, message our WhatsApp desk directly.',
            category: 'Booking',
            sortOrder: 1,
          },
          {
            faqKey: 'airports-emirates-coverage',
            questionEn: 'Which UAE airports and emirates does GMG Transport LLC cover?',
            answerEn:
              'Our licensed chauffeurs serve Dubai International (DXB), Al Maktoum International (DWC), Zayed International Abu Dhabi (AUH), and Sharjah International (SHJ), as well as inter-emirate transfers across Dubai, Sharjah, Abu Dhabi, Ajman, UAQ, Ras Al Khaimah, and Fujairah.',
            category: 'Coverage',
            sortOrder: 2,
          },
          {
            faqKey: 'driver-licensing',
            questionEn: 'Are your drivers experienced and professionally licensed?',
            answerEn:
              'Yes. GMG Transport LLC operates with a dedicated team of 12 full-time UAE-licensed drivers, clean modern vehicles, regular safety inspections, and commercial transport insurance.',
            category: 'Safety',
            sortOrder: 3,
          },
          {
            faqKey: 'flight-tracking',
            questionEn: 'Do you track incoming flights for airport pickups?',
            answerEn:
              'Yes. Share your flight number when booking and our dispatch team monitors landing times so your driver adjusts pickup timing if your flight arrives early or is delayed.',
            category: 'Airports',
            sortOrder: 4,
          },
          {
            faqKey: 'hourly-full-day-packages',
            questionEn: 'Can I book a vehicle with a driver on an hourly or full-day basis?',
            answerEn:
              'Yes. We offer flexible hourly and full-day chauffeur packages for corporate roadshows, hotel excursions, family sightseeing, and conference shuttles.',
            category: 'Booking',
            sortOrder: 5,
          },
          {
            faqKey: 'modify-or-cancel',
            questionEn: 'How do I modify or cancel an existing reservation?',
            answerEn:
              'Contact our dispatch team via phone or WhatsApp with your booking reference. Free modifications or cancellations apply within the notice window stated in our Cancellation Policy.',
            category: 'Policies',
            sortOrder: 6,
          },
        ];
        for (const item of defaultFaqs) {
          await db
            .insert(faqItems)
            .values(item)
            .onConflictDoNothing({ target: faqItems.faqKey });
        }

        const defaultLicenses = [
          {
            code: 'UAE-DED-2022',
            titleEn: 'UAE Commercial Trade License',
            titleAr: 'الرخصة التجارية الإماراتية',
            detailEn: 'GMG TRANSPORT LLC · Established 2022 · Passenger Transport by Rented Vehicles & Buses',
            detailAr: 'شركة GMG للنقليات ذ.م.م · تأسست 2022 · نشاط نقل الركاب بالمركبات والحافلات',
            sortOrder: 1,
          },
          {
            code: 'RTA / SRTA',
            titleEn: 'UAE Road & Transport Authority Permits',
            titleAr: 'تصاريح هيئات الطرق والمواصلات',
            detailEn: 'Active vehicle operating permits for inter-Emirate passenger transfers and tourism charters.',
            detailAr: 'تصاريح تشغيل سارية لنقل الركاب بين الإمارات والرحلات السياحية.',
            sortOrder: 2,
          },
          {
            code: 'COMPREHENSIVE',
            titleEn: 'Passenger & Third-Party Fleet Insurance',
            titleAr: 'تأمين شامل للأسطول والركاب',
            detailEn: 'Every SUV, van, minibus, and luxury coach carries full passenger liability coverage.',
            detailAr: 'تغطية تأمينية شاملة لكل مركبة ولكافة الركاب طوال مسار الرحلة.',
            sortOrder: 3,
          },
        ];
        for (const item of defaultLicenses) {
          await db
            .insert(companyLicenses)
            .values(item)
            .onConflictDoNothing({ target: companyLicenses.code });
        }

        // Seed default admin account if ADMIN_PASSWORD or ADMIN_PASSCODE is provided in env
        const adminPass = process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSCODE;
        const adminEmail = (
          process.env.ADMIN_EMAIL ||
          process.env.OWNER_EMAIL ||
          'karansinghgmtpt@gmail.com'
        )
          .trim()
          .toLowerCase();
        if (adminPass && adminEmail) {
          const existingAdmin = await db
            .select({ id: users.id })
            .from(users)
            .where(eq(users.email, adminEmail))
            .limit(1);
          if (existingAdmin.length === 0) {
            const passwordHash = await hashPassword(adminPass);
            await db.insert(users).values({
              uid: `adm-${crypto.randomUUID()}`,
              email: adminEmail,
              name: process.env.ADMIN_NAME || 'GMG Operations Admin',
              role: 'admin',
              status: 'active',
              isActive: true,
              emailVerified: true,
              otpEnabled: false,
              passwordHash,
            });
          }
        }
      } catch (err) {
        console.error('Seed check error:', err);
        seedPromise = null;
      }
    })();
  }
  return seedPromise;
}

function wrapDbError(message: string, error: unknown): never {
  console.error(message, error);
  throw new Error(message, { cause: error });
}

export async function getUserById(id: number) {
  try {
    const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return rows[0] || null;
  } catch (error) {
    wrapDbError('Failed to retrieve user profile.', error);
  }
}

export async function getUserByPhone(phone: string, excludeUserId?: number) {
  try {
    const cleaned = phone.trim();
    if (!cleaned) return null;
    const rows = excludeUserId
      ? await db
          .select()
          .from(users)
          .where(and(eq(users.phone, cleaned), ne(users.id, excludeUserId)))
          .limit(1)
      : await db.select().from(users).where(eq(users.phone, cleaned)).limit(1);
    return rows[0] || null;
  } catch (error) {
    wrapDbError('Failed to look up phone number.', error);
  }
}

export async function getUserByEmail(email: string) {
  try {
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.email, email.toLowerCase()))
      .limit(1);
    return rows[0] || null;
  } catch (error) {
    wrapDbError('Failed to look up account.', error);
  }
}

export async function upsertFirebaseUser(params: {
  uid: string;
  email: string;
  name: string;
  defaultRole: 'admin' | 'driver' | 'customer';
  emailVerified?: boolean;
}) {
  try {
    const emailLower = params.email.toLowerCase();
    const existingByEmail = await db
      .select()
      .from(users)
      .where(eq(users.email, emailLower))
      .limit(1);

    if (existingByEmail[0]) {
      const updated = await db
        .update(users)
        .set({
          uid: params.uid,
          name: existingByEmail[0].name || params.name,
          emailVerified: existingByEmail[0].emailVerified || Boolean(params.emailVerified),
          role:
            params.defaultRole === 'admin'
              ? 'admin'
              : existingByEmail[0].role,
        })
        .where(eq(users.id, existingByEmail[0].id))
        .returning();
      if (updated[0]) void syncUserToSupabase(updated[0]);
      return updated[0];
    }

    const inserted = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: emailLower,
        name: params.name,
        emailVerified: Boolean(params.emailVerified),
        role: params.defaultRole,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: emailLower,
          name: params.name,
          emailVerified: Boolean(params.emailVerified),
        },
      })
      .returning();
    if (inserted[0]) void syncUserToSupabase(inserted[0]);
    return inserted[0];
  } catch (error) {
    wrapDbError('Failed to synchronize user account.', error);
  }
}

export async function hasAnyClaimedAdmin(): Promise<boolean> {
  try {
    const rows = await db
      .select({ id: users.id, passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.role, 'admin'));
    return rows.some((r) => Boolean(r.passwordHash));
  } catch (error) {
    wrapDbError('Failed to check admin setup state.', error);
  }
}

export async function logAudit(params: {
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: string;
  details?: string;
  ipAddress?: string;
}) {
  try {
    const [created] = await db.insert(auditLogs).values(params).returning();
    if (created) {
      void syncAuditLogToSupabase(created);
    }
  } catch (error) {
    console.error('Audit log error:', error);
  }
}

export async function getPublicSiteData() {
  try {
    await ensureInitialSeed();
    const [
      fleetRows,
      contentRows,
      settingRows,
      passengerFleetRows,
      publicDriverRows,
      reviewRows,
      faqRows,
      licenseRows,
    ] = await Promise.all([
      db.select().from(fleet).orderBy(fleet.id),
      db.select().from(siteContent),
      db.select().from(settings),
      db
        .select()
        .from(passengerFleet)
        .where(eq(passengerFleet.isActive, true))
        .orderBy(asc(passengerFleet.sortOrder), asc(passengerFleet.id)),
      db
        .select()
        .from(publicDrivers)
        .where(eq(publicDrivers.isActive, true))
        .orderBy(asc(publicDrivers.sortOrder), asc(publicDrivers.id)),
      db
        .select()
        .from(customerReviews)
        .where(eq(customerReviews.isFeatured, true))
        .orderBy(asc(customerReviews.sortOrder), asc(customerReviews.id)),
      db
        .select()
        .from(faqItems)
        .where(eq(faqItems.isPublished, true))
        .orderBy(asc(faqItems.sortOrder), asc(faqItems.id)),
      db
        .select()
        .from(companyLicenses)
        .where(eq(companyLicenses.isActive, true))
        .orderBy(asc(companyLicenses.sortOrder), asc(companyLicenses.id)),
    ]);

    const contentMap: Record<string, string> = {};
    for (const row of contentRows) contentMap[row.key] = row.value;

    const publicSettingsKeys = new Set([
      'company_name',
      'established_year',
      'vat_enabled',
      'vat_rate_percent',
      'currency',
      'whatsapp_number',
      'office_location',
    ]);
    const settingsMap: Record<string, string> = {};
    for (const row of settingRows) {
      if (publicSettingsKeys.has(row.key)) {
        settingsMap[row.key] = row.value;
      }
    }

    return {
      fleet: fleetRows,
      content: contentMap,
      settings: settingsMap,
      passengerFleet: passengerFleetRows,
      publicDrivers: publicDriverRows,
      reviews: reviewRows,
      faqs: faqRows,
      licenses: licenseRows,
    };
  } catch (error) {
    wrapDbError('Failed to load site data.', error);
  }
}

export async function getSettingValue(key: string, fallback = ''): Promise<string> {
  try {
    const rows = await db.select().from(settings).where(eq(settings.key, key)).limit(1);
    return rows[0]?.value ?? fallback;
  } catch {
    return fallback;
  }
}

export async function createAdminOtp(email: string, otpHash: string, expiresAt: Date) {
  try {
    const emailLower = email.toLowerCase();
    await db
      .update(adminOtps)
      .set({ used: true })
      .where(and(eq(adminOtps.email, emailLower), eq(adminOtps.used, false)));

    const [created] = await db
      .insert(adminOtps)
      .values({
        email: emailLower,
        otpHash,
        expiresAt,
      })
      .returning();
    return created;
  } catch (error) {
    wrapDbError('Failed to store OTP challenge.', error);
  }
}

export async function getLatestActiveOtp(email: string) {
  try {
    const rows = await db
      .select()
      .from(adminOtps)
      .where(eq(adminOtps.email, email.toLowerCase()))
      .orderBy(desc(adminOtps.createdAt))
      .limit(1);
    return rows[0] || null;
  } catch (error) {
    wrapDbError('Failed to verify OTP challenge.', error);
  }
}

export async function incrementOtpAttempt(id: number) {
  try {
    const updated = await db
      .update(adminOtps)
      .set({ attempts: sql`${adminOtps.attempts} + 1` })
      .where(and(eq(adminOtps.id, id), eq(adminOtps.used, false), lt(adminOtps.attempts, 5)))
      .returning({ attempts: adminOtps.attempts });
    return updated[0]?.attempts ?? null;
  } catch (error) {
    wrapDbError('Failed to update OTP attempts.', error);
  }
}

export async function consumeValidOtpAtomic(id: number): Promise<boolean> {
  try {
    const updated = await db
      .update(adminOtps)
      .set({ used: true })
      .where(
        and(
          eq(adminOtps.id, id),
          eq(adminOtps.used, false),
          lt(adminOtps.attempts, 5),
          gt(adminOtps.expiresAt, new Date())
        )
      )
      .returning({ id: adminOtps.id });
    return updated.length > 0;
  } catch (error) {
    wrapDbError('Failed to finalize OTP verification.', error);
  }
}

export async function markOtpUsed(id: number) {
  try {
    await db.update(adminOtps).set({ used: true }).where(eq(adminOtps.id, id));
  } catch (error) {
    wrapDbError('Failed to finalize OTP verification.', error);
  }
}

export async function checkPersistentAccountLockout(
  key: string
): Promise<{ locked: boolean; retryAfterSec: number }> {
  const cleanKey = key.toLowerCase().trim();
  if (!cleanKey) return { locked: false, retryAfterSec: 0 };
  try {
    const rows = await db
      .select()
      .from(authLockouts)
      .where(eq(authLockouts.key, cleanKey))
      .limit(1);
    const entry = rows[0];
    if (!entry) return { locked: false, retryAfterSec: 0 };
    const now = Date.now();
    if (entry.lockedUntil && entry.lockedUntil.getTime() > now) {
      return {
        locked: true,
        retryAfterSec: Math.max(1, Math.ceil((entry.lockedUntil.getTime() - now) / 1000)),
      };
    }
    return { locked: false, retryAfterSec: 0 };
  } catch {
    return { locked: false, retryAfterSec: 0 };
  }
}

export async function recordPersistentFailedAttempt(
  key: string,
  maxFailuresBeforeLock = 5,
  windowMs = 15 * 60 * 1000,
  lockDurationMs = 15 * 60 * 1000
): Promise<{ justLocked: boolean; failures: number; lockDurationMin: number }> {
  const cleanKey = key.toLowerCase().trim();
  if (!cleanKey) return { justLocked: false, failures: 0, lockDurationMin: 0 };
  const now = new Date();
  const nextWindow = new Date(now.getTime() + windowMs);
  const lockMinutes = Math.round(lockDurationMs / 60000);

  try {
    const rows = await db
      .select()
      .from(authLockouts)
      .where(eq(authLockouts.key, cleanKey))
      .limit(1);
    const existing = rows[0];

    if (!existing || existing.windowResetAt.getTime() <= now.getTime()) {
      await db
        .insert(authLockouts)
        .values({
          key: cleanKey,
          failures: 1,
          windowResetAt: nextWindow,
          lockedUntil: null,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: authLockouts.key,
          set: {
            failures: 1,
            windowResetAt: nextWindow,
            lockedUntil: null,
            updatedAt: now,
          },
        });
      return { justLocked: false, failures: 1, lockDurationMin: lockMinutes };
    }

    const nextFailures = existing.failures + 1;
    const currentlyLocked = existing.lockedUntil && existing.lockedUntil.getTime() > now.getTime();
    const shouldLock = nextFailures >= maxFailuresBeforeLock && !currentlyLocked;
    const nextLockedUntil = shouldLock
      ? new Date(now.getTime() + lockDurationMs)
      : existing.lockedUntil;

    await db
      .update(authLockouts)
      .set({
        failures: nextFailures,
        lockedUntil: nextLockedUntil,
        updatedAt: now,
      })
      .where(eq(authLockouts.id, existing.id));

    return { justLocked: shouldLock, failures: nextFailures, lockDurationMin: lockMinutes };
  } catch {
    return { justLocked: false, failures: 1, lockDurationMin: lockMinutes };
  }
}

export async function clearPersistentAccountLockout(key: string): Promise<void> {
  const cleanKey = key.toLowerCase().trim();
  if (!cleanKey) return;
  try {
    await db.delete(authLockouts).where(eq(authLockouts.key, cleanKey));
  } catch {
    // Non-fatal lockout cleanup
  }
}

export async function getAdminOverviewStats() {
  try {
    await ensureInitialSeed();
    const [allBookings, allTrips, allFleet, allUsers, allInvoices, allExpenses] =
      await Promise.all([
        db.select().from(bookings),
        db.select().from(trips),
        db.select().from(fleet),
        db.select().from(users),
        db.select().from(invoices),
        db.select().from(expenses),
      ]);

    const now = new Date();
    const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const totalBookings = allBookings.length;
    const pendingBookings = allBookings.filter((b) => b.status === 'Pending Review').length;
    const activeTrips = allTrips.filter((t) => t.status !== 'Delivered').length;
    const completedTrips = allTrips.filter((t) => t.status === 'Delivered').length;
    const totalCustomers = allUsers.filter((u) => u.role === 'customer').length;

    const monthlyRevenue = allInvoices
      .filter((inv) => inv.createdAt.toISOString().startsWith(currentMonthPrefix))
      .reduce((sum, inv) => sum + inv.paidAmountAed, 0);

    const totalRevenue = allInvoices.reduce((sum, inv) => sum + inv.paidAmountAed, 0);
    const outstandingPayments = allInvoices
      .filter((inv) => inv.status !== 'Paid')
      .reduce((sum, inv) => sum + Math.max(0, inv.totalAmountAed - inv.paidAmountAed), 0);

    const totalExpenses = allExpenses.reduce((sum, exp) => sum + exp.amountAed, 0);
    const availableFleet = allFleet.filter((f) => f.status === 'Available').length;

    return {
      totalBookings,
      pendingBookings,
      activeTrips,
      completedTrips,
      totalCustomers,
      monthlyRevenue,
      totalRevenue,
      outstandingPayments,
      totalExpenses,
      availableFleet,
      totalFleet: allFleet.length,
    };
  } catch (error) {
    wrapDbError('Failed to compute dashboard metrics.', error);
  }
}

export {
  db,
  users,
  fleet,
  drivers,
  driversProfile,
  passwordResets,
  authLockouts,
  bookings,
  trips,
  quotations,
  invoices,
  payments,
  expenses,
  enquiries,
  siteContent,
  settings,
  auditLogs,
  bookingAlerts,
  customerDocuments,
  webauthnCredentials,
  passengerFleet,
  publicDrivers,
  customerReviews,
  faqItems,
  companyLicenses,
};
