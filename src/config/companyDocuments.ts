export interface OfficialCompanyDocument {
  id: 'trade-license' | 'vat-certificate' | 'haulier-coi';
  referenceCode: string;
  titleEn: string;
  titleAr: string;
  issuerEn: string;
  issuerAr: string;
  validityLabelEn: string;
  validityLabelAr: string;
  summaryEn: string;
  summaryAr: string;
  facts: {
    labelEn: string;
    labelAr: string;
    value: string;
    mono?: boolean;
  }[];
  filePath: string;
  downloadFilename: string;
}

export const VERIFIED_COMPANY_LEGAL_DETAILS = {
  legalNameEn: 'G M G TRANSPORT L.L.C',
  vatLegalNameEn: 'G M G TRANSPORT LLC',
  legalNameAr: 'جي ام جي للنقليات ش.ذ.م.م',
  dedLicenseNumber: '1090842',
  registerNumber: '1782828',
  dcciNumber: '417249',
  licensingAuthority: 'Dubai Department of Economic Development (DED)',
  legalForm: 'Limited Liability Company (LLC)',
  manager: 'DHIAN SINGH WARIAM SINGH',
  tradeLicenseIssueDate: '07/09/2022',
  tradeLicenseExpiryDate: '06/09/2027',
  licenseAddress: 'Office M-63, Al Qusais 2, Dubai, UAE (Parcel ID 233-668)',
  licensedActivities: [
    'Raw Materials Transport by Road',
    'Transport by Refrigerator Trucks',
    'Cargo Transport by Heavy Trucks',
    'Cargo Transport by Light Trucks',
  ],
  vatTrn: '104022334700003',
  vatAuthority: 'Federal Tax Authority (UAE)',
  vatEffectiveDate: '01/02/2023',
  vatIssueDate: '30/01/2023',
  vatRegisteredAddress: '128, NAIF, ABBASI BUILDING, DUBAI, 734, Dubai',
  vatContactPhone: '+971557806988',
  coiInsurer: 'Orient Insurance PJSC (CR 51814)',
  coiPolicyNumber: 'P/01/2037/2026/140',
  coiPeriod: '21.09.2026 – 20.09.2027',
  coiCoverLimits: 'AED 300,000 per incident / occurrence · AED 1,000,000 aggregate',
  coiThirdPartyContainerLimit: 'AED 20,000 any one accident or occurrence & annual aggregate',
  coiDeductible: 'AED 12,500 per incident · AED 3,500 per claim for Third Party Containers',
  coiTerritory: 'UAE only (Road Haulier · Freight Services)',
} as const;

export const OFFICIAL_COMPANY_DOCUMENTS: OfficialCompanyDocument[] = [
  {
    id: 'trade-license',
    referenceCode: 'DED #1090842',
    titleEn: 'Dubai Commercial Trade License',
    titleAr: 'الرخصة التجارية لدبي',
    issuerEn: 'Dubai Department of Economy & Tourism (DED)',
    issuerAr: 'دائرة الاقتصاد والسياحة بدبي',
    validityLabelEn: 'Valid: 07/09/2022 – 06/09/2027',
    validityLabelAr: 'صالح: 07/09/2022 – 06/09/2027',
    summaryEn:
      'Active LLC commercial registration authorizing Cargo Transport by Heavy & Light Trucks, Refrigerator Trucks, and Raw Materials Transport by Road.',
    summaryAr:
      'رخصة تجارية سارية لشركة ذات مسؤولية محدودة لنقل البضائع بالشاحنات الثقيلة والخفيفة والمبردة ونقل المواد الأولية برياً.',
    facts: [
      { labelEn: 'Legal Name', labelAr: 'الاسم القانوني', value: 'G M G TRANSPORT L.L.C' },
      { labelEn: 'License No.', labelAr: 'رقم الرخصة', value: '1090842', mono: true },
      { labelEn: 'Register / DCCI', labelAr: 'السجل / الغرفة', value: '1782828 / 417249', mono: true },
      { labelEn: 'Expiry Date', labelAr: 'تاريخ الانتهاء', value: '06/09/2027', mono: true },
    ],
    filePath: '/assets/aistudio/TRADE_LICENCE__4__d55c6854.pdf',
    downloadFilename: 'GMG_TRANSPORT_LLC_Trade_License_1090842.pdf',
  },
  {
    id: 'vat-certificate',
    referenceCode: 'TRN 104022334700003',
    titleEn: 'UAE VAT Registration Certificate',
    titleAr: 'شهادة التسجيل في ضريبة القيمة المضافة',
    issuerEn: 'Federal Tax Authority (UAE)',
    issuerAr: 'الهيئة الاتحادية للضرائب (الإمارات)',
    validityLabelEn: 'Effective: 01/02/2023',
    validityLabelAr: 'التسجيل الفعلي: 01/02/2023',
    summaryEn:
      'Federal Tax Authority VAT registration for G M G TRANSPORT LLC linked directly to Dubai DED License No. 1090842.',
    summaryAr:
      'تسجيل رسمي في ضريبة القيمة المضافة لدى الهيئة الاتحادية للضرائب مرتبط بالرخصة التجارية رقم 1090842.',
    facts: [
      { labelEn: 'TRN', labelAr: 'الرقم الضريبي', value: '104022334700003', mono: true },
      { labelEn: 'Registered Entity', labelAr: 'الكيان المسجل', value: 'G M G TRANSPORT LLC' },
      { labelEn: 'Linked License', labelAr: 'الرخصة المرتبطة', value: 'DED 1090842', mono: true },
      { labelEn: 'Effective Date', labelAr: 'تاريخ التسجيل', value: '01/02/2023', mono: true },
    ],
    filePath: '/assets/aistudio/VAT__Registration_Certificate_On_30.JAN.2023_8___1___4__0727f85e.pdf',
    downloadFilename: 'GMG_TRANSPORT_LLC_VAT_Certificate_TRN_104022334700003.pdf',
  },
  {
    id: 'haulier-coi',
    referenceCode: 'P/01/2037/2026/140',
    titleEn: 'Haulier Liability Certificate of Insurance',
    titleAr: 'شهادة تأمين مسؤولية الناقل البري',
    issuerEn: 'Orient Insurance PJSC (Al-Futtaim)',
    issuerAr: 'شركة أورينت للتأمين ش.م.ع',
    validityLabelEn: 'Period: 21.09.2026 – 20.09.2027',
    validityLabelAr: 'الفترة: 21.09.2026 – 20.09.2027',
    summaryEn:
      'Road Haulier Freight Services cover within the UAE up to AED 300,000 per occurrence (AED 1,000,000 aggregate) and AED 20,000 Third Party Containers.',
    summaryAr:
      'تغطية تأمينية لخدمات النقل البري داخل الإمارات بحد 300,000 درهم للحادث و1,000,000 درهم إجمالي سنوي مع تغطية حاويات الطرف الثالث.',
    facts: [
      { labelEn: 'Policy No.', labelAr: 'رقم الوثيقة', value: 'P/01/2037/2026/140', mono: true },
      { labelEn: 'Per Incident / Agg.', labelAr: 'الحد الأقصى', value: 'AED 300K / 1M', mono: true },
      { labelEn: '3rd Party Containers', labelAr: 'حاويات الغير', value: 'AED 20,000', mono: true },
      { labelEn: 'Territory', labelAr: 'النطاق الجغرافي', value: 'UAE only' },
    ],
    filePath: '/assets/aistudio/GMG_TRANSPORT___-_COI_-_2026__1___4__e1c28aba.pdf',
    downloadFilename: 'GMG_TRANSPORT_LLC_COI_2026_2027.pdf',
  },
];
