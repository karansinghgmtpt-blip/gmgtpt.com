export type UserRole = 'admin' | 'driver' | 'customer';
export type UserStatus = 'active' | 'pending' | 'blocked';

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  companyName?: string | null;
  phone?: string | null;
  avatarUrl?: string | null;
  role: UserRole;
  isOwner?: boolean;
  status?: UserStatus;
  hasPassword?: boolean;
  createdAt?: string;
}

export interface DriverProfileRecord {
  id: number;
  userId: number;
  licenseNumber: string;
  vehicleType: string;
  vehicleNumber: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface DirectoryUserRecord {
  id: number;
  email: string;
  name: string;
  companyName: string | null;
  phone: string | null;
  role: UserRole;
  status: UserStatus;
  isActive: boolean;
  otpEnabled: boolean;
  createdAt: string;
  licenseNumber: string | null;
  vehicleType: string | null;
  vehicleNumber: string | null;
  fleetStatus: string | null;
  driverId?: number | null;
  photoUrl?: string | null;
  bookingCount: number;
  totalBilledAed: number;
}

export interface FleetUnit {
  id: number;
  unitCode: string;
  title: string;
  truckType: string;
  containerCapacity: string;
  status: string;
  imageUrl: string;
  notes: string | null;
}

export interface BookingDocumentRecord {
  id: number;
  bookingId: number;
  originalName: string;
  storedFilename: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface BookingRecord {
  id: number;
  bookingRef: string;
  jobNumber?: string | null;
  customerName: string;
  companyName: string;
  email: string;
  phone: string;
  pickupLocation: string;
  pickupLocationName?: string | null;
  pickupLat: number | null;
  pickupLng: number | null;
  deliveryLocation: string;
  deliveryLocationName?: string | null;
  deliveryLat: number | null;
  deliveryLng: number | null;
  deliveryContactName?: string | null;
  deliveryContactPhone?: string | null;
  deliveryContactDesignation?: string | null;
  estimatedDistanceKm: number | null;
  estimatedDurationMin: number | null;
  containerSize: string;
  truckType: string;
  loadingDate: string;
  loadingTime?: string | null;
  providerName?: string | null;
  acceptedAt?: string | null;
  rejectionReason?: string | null;
  additionalInstructions: string | null;
  documentName: string | null;
  documentPath: string | null;
  documents?: BookingDocumentRecord[];
  status: string;
  createdAt: string;
}

export interface NotificationRecord {
  id: number;
  userId: number;
  title: string;
  body: string;
  bookingId: number | null;
  bookingRef: string | null;
  type: string;
  isRead: boolean;
  createdAt: string;
}

export interface DriverRecord {
  id: number;
  userId: number | null;
  fullName: string;
  phone: string;
  email: string;
  assignedTruckId: number | null;
  status: string;
  notes: string | null;
  photoUrl?: string | null;
  photoUpdatedAt?: string | null;
  licenseNumber?: string | null;
  vehicleType?: string | null;
  vehicleNumber?: string | null;
}

export interface TripDocumentRecord {
  id: number;
  tripId: number;
  docCategory: string;
  originalName: string;
  attachmentFilename: string;
  storedFilename: string;
  mimeType: string;
  sizeBytes: number;
  sha256?: string;
  createdAt: string | Date;
}

export interface TripRecord {
  id: number;
  tripRef: string;
  bookingId: number | null;
  driverId: number;
  fleetId: number | null;
  customerName: string;
  pickupLocation: string;
  pickupLocationName?: string | null;
  pickupLat: number | null;
  pickupLng: number | null;
  deliveryLocation: string;
  deliveryLocationName?: string | null;
  deliveryLat: number | null;
  deliveryLng: number | null;
  containerSize: string;
  containerNumber: string | null;
  scheduledDate: string;
  scheduledTime?: string | null;
  pickupContact?: string | null;
  dropoffContact?: string | null;
  cargoDescription?: string | null;
  vehicleRequired?: string | null;
  vehiclePlate?: string | null;
  messageLanguage?: string | null;
  ccEmail?: string | null;
  dispatcherName?: string | null;
  dispatcherPhone?: string | null;
  dispatchLogSummary?: string | null;
  documentsSentVia?: string | null;
  driverConfirmedAt?: string | null;
  documents?: TripDocumentRecord[];
  status: 'Assigned' | 'Reached Pickup' | 'Loaded' | 'In Transit' | 'Delivered';
  podPhotoPath: string | null;
  podNotes: string | null;
  deliveredAt: string | null;
  createdAt: string;
}

export interface QuotationRecord {
  id: number;
  quoteNumber: string;
  bookingId: number | null;
  customerName: string;
  companyName: string;
  customerEmail: string;
  customerPhone: string | null;
  pickupLocation: string;
  pickupLocationName?: string | null;
  pickupLat?: number | null;
  pickupLng?: number | null;
  deliveryLocation: string;
  deliveryLocationName?: string | null;
  deliveryLat?: number | null;
  deliveryLng?: number | null;
  serviceDescription: string;
  baseChargeAed: number;
  additionalChargesAed: number;
  vatApplicable: boolean;
  vatRatePercent: number;
  vatAmountAed: number;
  totalAmountAed: number;
  validUntil: string;
  status: string;
  notes: string | null;
  createdAt: string;
}

export interface InvoiceRecord {
  id: number;
  invoiceNumber: string;
  quotationId: number | null;
  bookingId: number | null;
  customerName: string;
  companyName: string;
  customerEmail: string;
  pickupLocation: string;
  pickupLocationName?: string | null;
  pickupLat?: number | null;
  pickupLng?: number | null;
  deliveryLocation: string;
  deliveryLocationName?: string | null;
  deliveryLat?: number | null;
  deliveryLng?: number | null;
  serviceDescription: string;
  subtotalAed: number;
  vatAmountAed: number;
  totalAmountAed: number;
  paidAmountAed: number;
  dueDate: string;
  status: string;
  createdAt: string;
}

export interface PaymentRecord {
  id: number;
  invoiceId: number;
  amountAed: number;
  paymentMethod: string;
  referenceNo: string | null;
  paymentDate: string;
  notes: string | null;
  createdAt: string;
}

export interface ExpenseRecord {
  id: number;
  category: string;
  description: string;
  amountAed: number;
  expenseDate: string;
  fleetId: number | null;
  createdAt: string;
}

export interface EnquiryRecord {
  id: number;
  enquiryType: string;
  name: string;
  companyName: string | null;
  email: string;
  phone: string;
  serviceType: string | null;
  pickupLocation: string | null;
  pickupLocationName?: string | null;
  pickupLat?: number | null;
  pickupLng?: number | null;
  deliveryLocation: string | null;
  deliveryLocationName?: string | null;
  deliveryLat?: number | null;
  deliveryLng?: number | null;
  containerSize: string | null;
  containerCount?: number | null;
  preferredDate?: string | null;
  message: string;
  status: string;
  createdAt: string;
}

export interface AuditLogRecord {
  id: number;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string | null;
  details: string | null;
  createdAt: string;
}

export type CustomerDocumentCategory =
  | 'Bill of Lading'
  | 'Invoice'
  | 'Proof of Delivery'
  | 'Customs & Packing'
  | 'Other';

export interface CustomerDocumentRecord {
  id: number;
  docUid: string;
  customerUserId: number;
  bookingId: number | null;
  tripId: number | null;
  bookingRef?: string | null;
  tripRef?: string | null;
  title: string;
  category: CustomerDocumentCategory;
  folder: string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  storageProvider: 'firebase_storage' | 'vault';
  storagePath: string;
  firebaseDownloadUrl: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PassengerFleetRecord {
  id: number;
  slug: string;
  imageUrl: string;
  nameEn: string;
  nameAr: string;
  capacityEn: string;
  capacityAr: string;
  descEn: string;
  descAr: string;
  altText: string;
  sortOrder: number;
}

export interface PublicDriverRecord {
  id: number;
  driverCode: string;
  nameEn: string;
  nameAr: string;
  photoUrl?: string | null;
  licenseNumber?: string | null;
  phone?: string | null;
  expYears: number;
  languagesEn: string;
  languagesAr: string;
  bioEn: string;
  bioAr: string;
  accentHue: string;
  sortOrder: number;
}

export interface CustomerReviewRecord {
  id: number;
  reviewSlug: string;
  reviewerName: string;
  roleEn: string;
  roleAr: string;
  quoteEn: string;
  quoteAr: string;
  rating: number;
  sortOrder: number;
}

export interface FaqItemRecord {
  id: number;
  faqKey: string;
  questionEn: string;
  answerEn: string;
  questionAr: string | null;
  answerAr: string | null;
  category: string;
  sortOrder: number;
}

export interface CompanyLicenseRecord {
  id: number;
  code: string;
  titleEn: string;
  titleAr: string;
  detailEn: string;
  detailAr: string;
  sortOrder: number;
}

export interface SavedLocationRecord {
  id: number;
  name: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
  category: 'preset' | 'custom' | string;
  useCount: number;
}

