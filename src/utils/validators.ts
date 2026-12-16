// Security validators and sanitizers

// File validation constants
export const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
export const MAX_IMAGE_WIDTH = 2400;
export const MAX_IMAGE_HEIGHT = 2400;

/**
 * Validate file size and type
 * @param file - File to validate
 * @returns { valid: boolean, error?: string }
 */
export const validateImageFile = (file: File): { valid: boolean; error?: string } => {
  // Check file size
  if (file.size > MAX_FILE_SIZE) {
    return {
      valid: false,
      error: `Fayl hajmi 5MB dan oshmasligi kerak. Hozirgi hajm: ${(file.size / 1024 / 1024).toFixed(1)}MB`
    };
  }

  // Check file type
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return {
      valid: false,
      error: `Faqat JPEG, PNG, WebP formatlar qabul qilinadi. Sizning formatiniz: ${file.type || 'Noma\'lum'}`
    };
  }

  return { valid: true };
};

/**
 * Validate image dimensions
 * @param file - File to validate
 * @returns Promise<{ valid: boolean, error?: string }>
 */
export const validateImageDimensions = (file: File): Promise<{ valid: boolean; error?: string }> => {
  return new Promise((resolve) => {
    const reader = new FileReader();
    
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        if (img.width > MAX_IMAGE_WIDTH || img.height > MAX_IMAGE_HEIGHT) {
          resolve({
            valid: false,
            error: `Rasm hajmi maksimum ${MAX_IMAGE_WIDTH}x${MAX_IMAGE_HEIGHT} piksel bo'lishi kerak. Siznikining: ${img.width}x${img.height}px`
          });
        } else {
          resolve({ valid: true });
        }
      };
      img.onerror = () => {
        resolve({
          valid: false,
          error: 'Rasm yuklanib bo\'lmadi. Fayl damaged bo\'lishi mumkin.'
        });
      };
      img.src = e.target?.result as string;
    };
    
    reader.onerror = () => {
      resolve({
        valid: false,
        error: 'Fayl o\'qilmadi'
      });
    };
    
    reader.readAsDataURL(file);
  });
};

/**
 * Sanitize text input (prevent XSS)
 * @param text - Text to sanitize
 * @returns Sanitized text
 */
export const sanitizeText = (text: string): string => {
  if (!text) return '';
  return text
    .trim()
    .slice(0, 500) // Max 500 characters
    .replace(/<script[^>]*>.*?<\/script>/gi, '') // Remove script tags
    .replace(/[<>]/g, '') // Remove angle brackets
    .replace(/javascript:/gi, ''); // Remove javascript protocol
};

/**
 * Validate product name
 * @param name - Product name to validate
 * @returns { valid: boolean, error?: string }
 */
export const validateProductName = (name: string): { valid: boolean; error?: string } => {
  const sanitized = sanitizeText(name);
  
  if (!sanitized || sanitized.length < 2) {
    return {
      valid: false,
      error: 'Mahsulot nomi kamida 2 ta belgidan iborat bo\'lishi kerak'
    };
  }
  
  if (sanitized.length > 100) {
    return {
      valid: false,
      error: 'Mahsulot nomi 100 ta belgidan oshmasligi kerak'
    };
  }
  
  return { valid: true };
};

/**
 * Validate description
 * @param desc - Description to validate
 * @returns { valid: boolean, error?: string }
 */
export const validateDescription = (desc: string): { valid: boolean; error?: string } => {
  if (!desc || desc.trim().length === 0) {
    return { valid: true }; // Optional field
  }
  
  const sanitized = sanitizeText(desc);
  
  if (sanitized.length > 500) {
    return {
      valid: false,
      error: 'Tavsif 500 ta belgidan oshmasligi kerak'
    };
  }
  
  return { valid: true };
};

/**
 * Validate phone number (Uzbek format)
 * @param phone - Phone number to validate
 * @returns { valid: boolean, error?: string }
 */
export const validatePhoneNumber = (phone: string): { valid: boolean; error?: string } => {
  const cleaned = phone.replace(/\D/g, '');
  
  // Uzbekistan phone: +998 XX XXX XXXX
  if (!cleaned.match(/^998\d{9}$/) && !cleaned.match(/^\d{9}$/) && !cleaned.match(/^\+998\d{9}$/)) {
    return {
      valid: false,
      error: 'Telefon raqami noto\'g\'ri. Misol: +998 90 123 45 67'
    };
  }
  
  return { valid: true };
};

/**
 * Validate user name
 * @param name - User name to validate
 * @returns { valid: boolean, error?: string }
 */
export const validateUserName = (name: string): { valid: boolean; error?: string } => {
  const sanitized = sanitizeText(name);
  
  if (!sanitized || sanitized.length < 2) {
    return {
      valid: false,
      error: 'Ismingiz kamita 2 ta belgidan iborat bo\'lishi kerak'
    };
  }
  
  if (sanitized.length > 50) {
    return {
      valid: false,
      error: 'Ismingiz 50 ta belgidan oshmasligi kerak'
    };
  }
  
  return { valid: true };
};

/**
 * Validate address
 * @param address - Address to validate
 * @returns { valid: boolean, error?: string }
 */
export const validateAddress = (address: string): { valid: boolean; error?: string } => {
  const sanitized = sanitizeText(address);
  
  if (!sanitized || sanitized.length < 5) {
    return {
      valid: false,
      error: 'Manzil kamita 5 ta belgidan iborat bo\'lishi kerak'
    };
  }
  
  if (sanitized.length > 200) {
    return {
      valid: false,
      error: 'Manzil 200 ta belgidan oshmasligi kerak'
    };
  }
  
  return { valid: true };
};

/**
 * Check rate limiting - prevent rapid order creation
 * @param userId - User ID
 * @param maxOrdersPerHour - Maximum orders allowed per hour (default: 5)
 * @returns { allowed: boolean, remainingTime?: number }
 */
export const checkOrderRateLimit = (userId: string, maxOrdersPerHour: number = 5): { allowed: boolean; remainingTime?: number } => {
  const key = `order_limit_${userId}`;
  const now = Date.now();
  const limit = localStorage.getItem(key);
  
  if (!limit) {
    // First order, store timestamp
    localStorage.setItem(key, JSON.stringify({ count: 1, timestamp: now }));
    return { allowed: true };
  }
  
  try {
    const data = JSON.parse(limit);
    const timeDiff = now - data.timestamp;
    const oneHour = 60 * 60 * 1000;
    
    if (timeDiff > oneHour) {
      // Reset after 1 hour
      localStorage.setItem(key, JSON.stringify({ count: 1, timestamp: now }));
      return { allowed: true };
    }
    
    if (data.count >= maxOrdersPerHour) {
      const remainingTime = Math.ceil((oneHour - timeDiff) / 1000 / 60); // in minutes
      return {
        allowed: false,
        remainingTime
      };
    }
    
    // Increment counter
    localStorage.setItem(key, JSON.stringify({ count: data.count + 1, timestamp: data.timestamp }));
    return { allowed: true };
  } catch (e) {
    // Reset on error
    localStorage.setItem(key, JSON.stringify({ count: 1, timestamp: now }));
    return { allowed: true };
  }
};

/**
 * Mask sensitive data (phone, card number)
 * @param text - Text to mask
 * @param type - Type of sensitive data ('phone' | 'card')
 * @returns Masked text
 */
export const maskSensitiveData = (text: string, type: 'phone' | 'card' = 'phone'): string => {
  if (type === 'phone') {
    const cleaned = text.replace(/\D/g, '');
    if (cleaned.length >= 9) {
      return `+998 ${cleaned.slice(-9, -4)} ${cleaned.slice(-4).split('').join(' ')}`;
    }
    return text;
  }
  
  if (type === 'card') {
    // Show only last 4 digits
    const last4 = text.slice(-4);
    const masked = '*'.repeat(Math.max(0, text.length - 4)) + last4;
    return masked.replace(/(.{4})/g, '$1 ').trim();
  }
  
  return text;
};

/**
 * Validate price
 * @param price - Price to validate
 * @returns { valid: boolean, error?: string }
 */
export const validatePrice = (price: string | number): { valid: boolean; error?: string } => {
  const numPrice = typeof price === 'string' ? Number(price) : price;
  
  if (isNaN(numPrice) || numPrice <= 0) {
    return {
      valid: false,
      error: 'Narx 0 dan katta bo\'lishi kerak'
    };
  }
  
  return { valid: true };
};

/**
 * Format Uzbek phone number (+998 XX XXX-XX-XX) cleanly without backspace traps.
 * @param val - Input phone string
 * @returns Formatted phone string
 */
export const formatUzPhone = (val: string): string => {
  if (!val) return '+998 ';
  const digits = val.replace(/\D/g, '');
  let raw = digits;
  if (raw.startsWith('998')) raw = raw.slice(3);
  raw = raw.slice(0, 9);

  if (raw.length === 0) return '+998 ';
  if (raw.length <= 2) {
    return `+998 (${raw}`;
  }
  if (raw.length <= 5) {
    return `+998 (${raw.slice(0, 2)}) ${raw.slice(2)}`;
  }
  if (raw.length <= 7) {
    return `+998 (${raw.slice(0, 2)}) ${raw.slice(2, 5)}-${raw.slice(5)}`;
  }
  return `+998 (${raw.slice(0, 2)}) ${raw.slice(2, 5)}-${raw.slice(5, 7)}-${raw.slice(7)}`;
};

/**
 * Detects whether a working hours string represents 24/7 operation.
 * Converts any `24{any character(s)}7` variant (e.g., "24.7", "24-7", "24:7", "24 7", "24/7", etc.),
 * "24 soat", or full-day 00:00-23:59 / 00:00-00:00 ranges.
 */
export const is24HoursValue = (hoursStr?: string): boolean => {
  if (!hoursStr) return false;
  const str = hoursStr.trim();
  if (!str) return false;

  if (/(?:^|[^\d:])24[^0-9\r\n]+0?7(?![\d:])/i.test(str)) {
    return true;
  }

  if (/\b24\s*soat\b/i.test(str)) {
    return true;
  }

  const normalizedClock = str.replace(/[–—~]/g, '-').replace(/\s+/g, ' ');
  if (/^0?0[:.]00\s*-\s*(?:23[:.]59|0?0[:.]00)$/.test(normalizedClock)) {
    return true;
  }

  return false;
};

/**
 * Formats working hours into strict "HH:MM - HH:MM" or "24/7".
 * Any 24{istalgan belgi}7 variant is normalized to "24/7".
 */
export const formatHoursString = (hoursStr?: string): string => {
  if (!hoursStr || !hoursStr.trim()) return '08:00 - 23:00';
  const str = hoursStr.trim();

  if (is24HoursValue(str)) {
    return '24/7';
  }

  const norm = str.replace(/[–—~]/g, '-');
  const match = norm.match(/(\d{1,2})[:.]?(\d{2})?\s*[-–—~\s]+\s*(\d{1,2})[:.]?(\d{2})?/);

  if (match) {
    let startH = parseInt(match[1], 10);
    let startM = match[2] ? parseInt(match[2], 10) : 0;
    let endH = parseInt(match[3], 10);
    let endM = match[4] ? parseInt(match[4], 10) : 0;

    if (!isNaN(startH) && !isNaN(endH)) {
      startH = Math.min(Math.max(startH, 0), 23);
      startM = Math.min(Math.max(startM, 0), 59);
      endH = Math.min(Math.max(endH, 0), 23);
      endM = Math.min(Math.max(endM, 0), 59);

      const sH = startH.toString().padStart(2, '0');
      const sM = startM.toString().padStart(2, '0');
      const eH = endH.toString().padStart(2, '0');
      const eM = endM.toString().padStart(2, '0');

      const formatted = `${sH}:${sM} - ${eH}:${eM}`;
      if (formatted === '00:00 - 23:59' || formatted === '00:00 - 00:00') {
        return '24/7';
      }
      return formatted;
    }
  }

  return str;
};

// ============ UNIFORM @ou.uz ACCOUNT EMAIL HELPERS ============
export const OU_EMAIL_DOMAIN = 'ou.uz';
export const LEGACY_EMAIL_DOMAIN = 'online-market.uz';

export const sanitizeEmailLocalPart = (value: string): string => {
  return (value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '_')
    .replace(/^[_.-]+|[_.-]+$/g, '')
    .slice(0, 64);
};

export const normalizeUzPhone12 = (phone: string): string => {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length === 9) return `998${digits}`;
  return digits;
};

export const buildCustomerEmail = (phoneOrDigits: string, suffix?: string): string => {
  const std12 = normalizeUzPhone12(phoneOrDigits);
  const base = std12 || sanitizeEmailLocalPart(phoneOrDigits) || 'user';
  const cleanSuffix = suffix ? `.${sanitizeEmailLocalPart(suffix)}` : '';
  return `${base}${cleanSuffix}@${OU_EMAIL_DOMAIN}`;
};

export const buildLegacyCustomerEmail = (phoneOrDigits: string): string => {
  const std12 = normalizeUzPhone12(phoneOrDigits);
  const base = std12 || sanitizeEmailLocalPart(phoneOrDigits) || 'user';
  return `${base}@${LEGACY_EMAIL_DOMAIN}`;
};

export const buildRoleAccountEmail = (
  prefix: 'subadmin' | 'courier' | 'store' | 'admin',
  identifier: string
): string => {
  const cleanId = sanitizeEmailLocalPart(identifier) || 'account';
  return `${prefix}_${cleanId}@${OU_EMAIL_DOMAIN}`;
};

export const buildCustomerAuthCandidateEmails = (
  phoneOrDigits?: string,
  storedEmail?: string | null
): string[] => {
  const std12 = normalizeUzPhone12(phoneOrDigits || '');
  const last9 = std12.length >= 9 ? std12.slice(-9) : '';
  const candidates = [
    storedEmail ? storedEmail.trim().toLowerCase() : null,
    std12 ? `${std12}@${OU_EMAIL_DOMAIN}` : null,
    std12 ? `${std12}@${LEGACY_EMAIL_DOMAIN}` : null,
    last9 ? `${last9}@${OU_EMAIL_DOMAIN}` : null,
    last9 ? `${last9}@${LEGACY_EMAIL_DOMAIN}` : null,
  ].filter((v): v is string => Boolean(v && v.includes('@')));
  return Array.from(new Set(candidates));
};

