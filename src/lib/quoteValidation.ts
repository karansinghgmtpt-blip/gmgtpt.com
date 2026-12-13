export type ContainerEquipmentSize = '20ft' | '40ft' | 'Flatbed';

export interface DimensionPreset {
  id: string;
  label: string;
  size: ContainerEquipmentSize;
  dimensions: string;
}

export const CONTAINER_DIMENSION_PRESETS: DimensionPreset[] = [
  {
    id: '20ft-std',
    label: '20ft Standard ISO (6.06 × 2.44 × 2.59 m)',
    size: '20ft',
    dimensions: '6.06 × 2.44 × 2.59 m',
  },
  {
    id: '40ft-std',
    label: '40ft Standard ISO (12.19 × 2.44 × 2.59 m)',
    size: '40ft',
    dimensions: '12.19 × 2.44 × 2.59 m',
  },
  {
    id: '40ft-hc',
    label: '40ft High Cube (12.19 × 2.44 × 2.89 m)',
    size: '40ft',
    dimensions: '12.19 × 2.44 × 2.89 m',
  },
  {
    id: 'flatbed-std',
    label: 'Flatbed / Open Cargo (13.60 × 2.50 × 2.80 m)',
    size: 'Flatbed',
    dimensions: '13.60 × 2.50 × 2.80 m',
  },
];

export function defaultDimensionsForSize(size: string): string {
  if (size === '20ft') return '6.06 × 2.44 × 2.59 m';
  if (size === 'Flatbed') return '13.60 × 2.50 × 2.80 m';
  return '12.19 × 2.44 × 2.59 m';
}

export interface DimensionValidationResult {
  valid: boolean;
  error: string | null;
  normalized: string;
  lengthM: number | null;
  widthM: number | null;
  heightM: number | null;
  volumeM3: number | null;
  unit: 'm' | 'ft';
}

const DIMENSION_PATTERN =
  /^\s*(\d+(?:\.\d{1,2})?)\s*(?:m|ft)?\s*[x×*]\s*(\d+(?:\.\d{1,2})?)\s*(?:m|ft)?\s*[x×*]\s*(\d+(?:\.\d{1,2})?)\s*(m|ft)?\s*$/i;

export function validateContainerDimensions(
  raw: string,
  containerSize: string
): DimensionValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      valid: false,
      error: 'Container dimensions are required in L × W × H format (e.g., 12.19 × 2.44 × 2.59 m).',
      normalized: '',
      lengthM: null,
      widthM: null,
      heightM: null,
      volumeM3: null,
      unit: 'm',
    };
  }

  const match = trimmed.match(DIMENSION_PATTERN);
  if (!match) {
    return {
      valid: false,
      error:
        'Use L × W × H format with numbers and unit (e.g., 12.19 × 2.44 × 2.59 m or 40 × 8 × 8.5 ft).',
      normalized: trimmed,
      lengthM: null,
      widthM: null,
      heightM: null,
      volumeM3: null,
      unit: 'm',
    };
  }

  const rawL = Number(match[1]);
  const rawW = Number(match[2]);
  const rawH = Number(match[3]);
  const unit = (match[4]?.toLowerCase() === 'ft' ? 'ft' : 'm') as 'm' | 'ft';

  if (
    !Number.isFinite(rawL) ||
    !Number.isFinite(rawW) ||
    !Number.isFinite(rawH) ||
    rawL <= 0 ||
    rawW <= 0 ||
    rawH <= 0
  ) {
    return {
      valid: false,
      error: 'Length, width, and height must all be greater than zero.',
      normalized: trimmed,
      lengthM: null,
      widthM: null,
      heightM: null,
      volumeM3: null,
      unit,
    };
  }

  const factor = unit === 'ft' ? 0.3048 : 1;
  const lengthM = Number((rawL * factor).toFixed(2));
  const widthM = Number((rawW * factor).toFixed(2));
  const heightM = Number((rawH * factor).toFixed(2));

  if (lengthM < 1.0 || lengthM > 16.5) {
    return {
      valid: false,
      error:
        unit === 'ft'
          ? 'Length must be between 3.3 ft and 54.1 ft for UAE road transport.'
          : 'Length must be between 1.00 m and 16.50 m for UAE road transport.',
      normalized: trimmed,
      lengthM,
      widthM,
      heightM,
      volumeM3: null,
      unit,
    };
  }

  if (containerSize === '20ft' && lengthM > 6.5) {
    return {
      valid: false,
      error:
        'Length exceeds 20ft container limit (6.06 m). Switch equipment to 40ft or Flatbed.',
      normalized: trimmed,
      lengthM,
      widthM,
      heightM,
      volumeM3: null,
      unit,
    };
  }

  if (containerSize === '40ft' && lengthM > 12.5) {
    return {
      valid: false,
      error:
        'Length exceeds 40ft container limit (12.19 m). Switch equipment to Flatbed / Open Cargo.',
      normalized: trimmed,
      lengthM,
      widthM,
      heightM,
      volumeM3: null,
      unit,
    };
  }

  if (widthM < 0.8 || widthM > 3.5) {
    return {
      valid: false,
      error:
        unit === 'ft'
          ? 'Width must be between 2.6 ft and 11.5 ft (max standard trailer width).'
          : 'Width must be between 0.80 m and 3.50 m (max standard trailer width).',
      normalized: trimmed,
      lengthM,
      widthM,
      heightM,
      volumeM3: null,
      unit,
    };
  }

  if (heightM < 0.5 || heightM > 4.3) {
    return {
      valid: false,
      error:
        unit === 'ft'
          ? 'Height must be between 1.6 ft and 14.1 ft (UAE bridge clearance).'
          : 'Height must be between 0.50 m and 4.30 m (UAE bridge clearance).',
      normalized: trimmed,
      lengthM,
      widthM,
      heightM,
      volumeM3: null,
      unit,
    };
  }

  const fmt = (n: number) => (Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2))));
  const normalized = `${fmt(rawL)} × ${fmt(rawW)} × ${fmt(rawH)} ${unit}`;
  const volumeM3 = Number((lengthM * widthM * heightM).toFixed(1));

  return {
    valid: true,
    error: null,
    normalized,
    lengthM,
    widthM,
    heightM,
    volumeM3,
    unit,
  };
}

export interface AddressValidationResult {
  valid: boolean;
  error: string | null;
  normalized: string;
}

const KNOWN_HUB_KEYWORDS = [
  'dubai',
  'jebel ali',
  'jafza',
  'dip',
  'al quoz',
  'ras al khor',
  'port rashid',
  'deira',
  'abu dhabi',
  'khalifa',
  'kizad',
  'mussafah',
  'musaffah',
  'icad',
  'al ain',
  'sharjah',
  'khalid port',
  'hamriyah',
  'sajaa',
  'ajman',
  'ras al khaimah',
  'rak',
  'al hamra',
  'fujairah',
  'khorfakkan',
  'umm al quwain',
  'uaq',
  'uae',
  'united arab emirates',
  'oman',
  'sohar',
  'sohar port',
  'muscat',
  'muscat port',
  'sultan qaboos',
  'salalah',
  'salalah port',
  'duqm',
  'duqm port',
  'suwaiq',
  'nizwa',
  'buraimi',
  'hatta',
  'دبي',
  'جبل علي',
  'أبوظبي',
  'ابوظبي',
  'كيزاد',
  'مصفح',
  'العين',
  'الشارقة',
  'عجمان',
  'رأس الخيمة',
  'الفجيرة',
  'أم القيوين',
  'عمان',
  'عُمان',
  'صحار',
  'مسقط',
  'صلالة',
  'الدقم',
];

function normalizeAddressForCompare(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function displayLocationName(
  primary?: string | null,
  fallback?: string | null
): string {
  const first = typeof primary === 'string' ? primary.trim().replace(/\s+/g, ' ') : '';
  if (first) return first;
  const second = typeof fallback === 'string' ? fallback.trim().replace(/\s+/g, ' ') : '';
  return second;
}

export function validateDeliveryContactName(raw: string): {
  valid: boolean;
  error: string | null;
  normalized: string;
} {
  const normalized = raw.trim().replace(/\s+/g, ' ');
  if (!normalized) {
    return {
      valid: false,
      error: 'Delivery contact person name is required.',
      normalized: '',
    };
  }
  if (/[<>]/.test(normalized)) {
    return {
      valid: false,
      error: 'Contact person name cannot contain < or > characters.',
      normalized,
    };
  }
  if (normalized.length < 2) {
    return {
      valid: false,
      error: 'Contact person name must be at least 2 characters.',
      normalized,
    };
  }
  if (normalized.length > 120) {
    return {
      valid: false,
      error: 'Contact person name must be 120 characters or fewer.',
      normalized,
    };
  }
  if (!/\p{L}/u.test(normalized)) {
    return {
      valid: false,
      error: 'Contact person name must include letters.',
      normalized,
    };
  }
  return { valid: true, error: null, normalized };
}

export function validateDeliveryContactPhone(raw: string): {
  valid: boolean;
  error: string | null;
  normalized: string;
  digits: string;
} {
  const trimmed = raw.trim();
  const compact = trimmed.replace(/\s+/g, '');

  if (!compact || compact === '+' || compact === '+971' || compact === '971') {
    return {
      valid: false,
      error: 'Delivery contact number is required (7 to 15 digits).',
      normalized: trimmed,
      digits: compact.replace(/\D/g, ''),
    };
  }

  if (!/^\+?\d+$/.test(compact)) {
    return {
      valid: false,
      error: 'Enter digits only (optional leading + country code), 7 to 15 digits.',
      normalized: compact,
      digits: compact.replace(/\D/g, ''),
    };
  }

  const digits = compact.startsWith('+') ? compact.slice(1) : compact;
  if (digits.length < 7 || digits.length > 15) {
    return {
      valid: false,
      error: 'Contact number must contain between 7 and 15 digits.',
      normalized: compact,
      digits,
    };
  }

  return {
    valid: true,
    error: null,
    normalized: compact,
    digits,
  };
}

export function validateDeliveryContactDesignation(raw?: string | null): {
  valid: boolean;
  error: string | null;
  normalized: string;
} {
  const normalized = (raw || '').trim().replace(/\s+/g, ' ');
  if (!normalized) {
    return { valid: true, error: null, normalized: '' };
  }
  if (/[<>]/.test(normalized)) {
    return {
      valid: false,
      error: 'Designation cannot contain < or > characters.',
      normalized,
    };
  }
  if (normalized.length > 120) {
    return {
      valid: false,
      error: 'Designation must be 120 characters or fewer.',
      normalized,
    };
  }
  return { valid: true, error: null, normalized };
}

export function formatDeliveryContactSummary(
  name?: string | null,
  phone?: string | null,
  designation?: string | null
): string {
  const cleanName = name?.trim();
  const cleanPhone = phone?.trim();
  const cleanRole = designation?.trim();
  if (!cleanName && !cleanPhone) return '';
  const namePart = cleanName && cleanRole ? `${cleanName} (${cleanRole})` : cleanName || cleanRole || '';
  return [namePart, cleanPhone].filter(Boolean).join(' · ');
}

export function validateAddressField(
  raw: string,
  role: 'pickup' | 'delivery',
  otherAddress?: string
): AddressValidationResult {
  const label = role === 'pickup' ? 'Pickup location' : 'Delivery location';
  const normalized = raw.trim().replace(/\s+/g, ' ');

  if (!normalized) {
    return {
      valid: false,
      error: `${label} is required.`,
      normalized: '',
    };
  }

  if (/[<>]/.test(normalized)) {
    return {
      valid: false,
      error: `${label} cannot contain < or > characters.`,
      normalized,
    };
  }

  if (normalized.length > 250) {
    return {
      valid: false,
      error: `${label} must be 250 characters or fewer.`,
      normalized,
    };
  }

  if (normalized.length < 3) {
    return {
      valid: false,
      error: `${label} must be at least 3 characters.`,
      normalized,
    };
  }

  if (!/[\p{L}\p{N}]/u.test(normalized)) {
    return {
      valid: false,
      error: `${label} must contain letters or numbers.`,
      normalized,
    };
  }

  if (/(.)\1{4,}/i.test(normalized)) {
    return {
      valid: false,
      error: `Enter a valid ${role} location name without repeated characters.`,
      normalized,
    };
  }

  if (otherAddress) {
    const otherNorm = normalizeAddressForCompare(otherAddress);
    if (otherNorm && otherNorm === normalizeAddressForCompare(normalized)) {
      return {
        valid: false,
        error: 'Pickup location and delivery location must not be the same.',
        normalized,
      };
    }
  }

  return {
    valid: true,
    error: null,
    normalized,
  };
}

export interface QuoteFieldErrors {
  name: string | null;
  companyName: string | null;
  email: string | null;
  phone: string | null;
  containerSize: string | null;
  containerCount: string | null;
  preferredDate: string | null;
  containerDimensions: string | null;
  pickupLocation: string | null;
  deliveryLocation: string | null;
  message: string | null;
}

export interface QuoteValidationInput {
  name: string;
  companyName: string;
  email: string;
  phone: string;
  containerSize: string;
  containerCount?: string | number;
  preferredDate?: string;
  containerDimensions: string;
  pickupLocation: string;
  deliveryLocation: string;
  message: string;
}

export function validateContainerCount(raw: string | number | undefined): {
  valid: boolean;
  count: number;
  error: string | null;
} {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return { valid: false, count: 1, error: 'Number of containers is required (1 to 50).' };
  }
  const num = Number(String(raw).trim());
  if (!Number.isInteger(num) || num < 1 || num > 50) {
    return { valid: false, count: 1, error: 'Enter a whole number of containers between 1 and 50.' };
  }
  return { valid: true, count: num, error: null };
}

export function validatePreferredDate(raw: string | undefined): {
  valid: boolean;
  normalized: string;
  error: string | null;
} {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return { valid: false, normalized: '', error: 'Preferred transport date is required.' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return { valid: false, normalized: trimmed, error: 'Use a valid date (YYYY-MM-DD).' };
  }
  const parsed = new Date(`${trimmed}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== trimmed) {
    return { valid: false, normalized: trimmed, error: 'Enter a valid calendar date.' };
  }
  const todayUtc = new Date().toISOString().slice(0, 10);
  if (trimmed < todayUtc) {
    return {
      valid: false,
      normalized: trimmed,
      error: 'Preferred date cannot be in the past.',
    };
  }
  return { valid: true, normalized: trimmed, error: null };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateQuoteForm(input: QuoteValidationInput): {
  isValid: boolean;
  errors: QuoteFieldErrors;
  dimensionsMeta: DimensionValidationResult;
  pickupMeta: AddressValidationResult;
  deliveryMeta: AddressValidationResult;
  countMeta: { valid: boolean; count: number; error: string | null };
  dateMeta: { valid: boolean; normalized: string; error: string | null };
} {
  const cleanName = input.name.trim();
  let nameErr: string | null = null;
  if (!cleanName) {
    nameErr = 'Full name is required.';
  } else if (cleanName.length < 2 || !/\p{L}/u.test(cleanName)) {
    nameErr = 'Enter your full name (at least 2 letters).';
  } else if (cleanName.length > 120 || /[<>]/.test(cleanName)) {
    nameErr = 'Full name contains invalid characters or exceeds 120 characters.';
  }

  const cleanCompany = input.companyName.trim();
  let companyErr: string | null = null;
  if (cleanCompany) {
    if (cleanCompany.length < 2) {
      companyErr = 'Company name must be at least 2 characters if provided.';
    } else if (cleanCompany.length > 160 || /[<>]/.test(cleanCompany)) {
      companyErr = 'Company name contains invalid characters or exceeds 160 characters.';
    }
  }

  const cleanEmail = input.email.trim();
  let emailErr: string | null = null;
  if (!cleanEmail) {
    emailErr = 'Email address is required.';
  } else if (cleanEmail.length > 160 || !EMAIL_RE.test(cleanEmail)) {
    emailErr = 'Enter a valid business or personal email address.';
  }

  const cleanPhone = input.phone.trim();
  const phoneDigits = cleanPhone.replace(/\D/g, '');
  let phoneErr: string | null = null;
  if (!cleanPhone) {
    phoneErr = 'Phone or WhatsApp number is required.';
  } else if (
    cleanPhone.length > 40 ||
    !/^[+\d\s\-()]+$/.test(cleanPhone) ||
    phoneDigits.length < 7 ||
    phoneDigits.length > 15
  ) {
    phoneErr = 'Enter a valid UAE/GCC phone number (e.g., +971 50 123 4567).';
  }

  const dimensionsMeta = validateContainerDimensions(
    input.containerDimensions,
    input.containerSize
  );
  const pickupMeta = validateAddressField(
    input.pickupLocation,
    'pickup',
    input.deliveryLocation
  );
  const deliveryMeta = validateAddressField(
    input.deliveryLocation,
    'delivery',
    input.pickupLocation
  );

  const countMeta =
    input.containerCount !== undefined
      ? validateContainerCount(input.containerCount)
      : { valid: true, count: 1, error: null };

  const dateMeta =
    input.preferredDate !== undefined
      ? validatePreferredDate(input.preferredDate)
      : { valid: true, normalized: '', error: null };

  const cleanMessage = input.message.trim();
  let messageErr: string | null = null;
  if (!cleanMessage) {
    messageErr = 'Cargo weight, volume, and schedule notes are required.';
  } else if (cleanMessage.length < 10) {
    messageErr = 'Please enter at least 10 characters describing cargo weight or schedule.';
  } else if (cleanMessage.length > 1800 || /[<>]/.test(cleanMessage)) {
    messageErr = 'Notes must be under 1,800 characters with no HTML tags.';
  }

  const errors: QuoteFieldErrors = {
    name: nameErr,
    companyName: companyErr,
    email: emailErr,
    phone: phoneErr,
    containerSize: null,
    containerCount: countMeta.error,
    preferredDate: dateMeta.error,
    containerDimensions: dimensionsMeta.error,
    pickupLocation: pickupMeta.error,
    deliveryLocation: deliveryMeta.error,
    message: messageErr,
  };

  const isValid = Object.values(errors).every((val) => val === null);

  return {
    isValid,
    errors,
    dimensionsMeta,
    pickupMeta,
    deliveryMeta,
    countMeta,
    dateMeta,
  };
}
