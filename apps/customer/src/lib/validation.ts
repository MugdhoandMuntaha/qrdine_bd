export interface ValidationRule {
  required?: string | boolean;
  minLength?: { value: number; message?: string };
  maxLength?: { value: number; message?: string };
  pattern?: { value: RegExp; message: string };
  custom?: (value: string) => string | null;
}

export interface FieldValidationState {
  error: string | null;
  isValid: boolean;
  touched: boolean;
}

export const BD_PHONE_REGEX = /^(?:\+?880|0)1[3-9]\d{8}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateField(value: string, rules: ValidationRule): string | null {
  const trimmed = value.trim();

  if (rules.required && !trimmed) {
    return typeof rules.required === 'string' ? rules.required : 'This field is required.';
  }

  if (!trimmed) return null;

  if (rules.minLength && trimmed.length < rules.minLength.value) {
    return (
      rules.minLength.message ||
      `Must be at least ${rules.minLength.value} characters.`
    );
  }

  if (rules.maxLength && trimmed.length > rules.maxLength.value) {
    return (
      rules.maxLength.message ||
      `Must be ${rules.maxLength.value} characters or fewer.`
    );
  }

  if (rules.pattern && !rules.pattern.value.test(trimmed)) {
    return rules.pattern.message;
  }

  if (rules.custom) {
    return rules.custom(trimmed);
  }

  return null;
}

export function validateEmail(email: string, required = true): string | null {
  return validateField(email, {
    required: required ? 'Email address is required.' : false,
    pattern: {
      value: EMAIL_REGEX,
      message: 'Enter a valid email address (e.g. name@example.com).',
    },
  });
}

export function validateBdPhone(phone: string, required = false): string | null {
  const normalized = phone.replace(/[\s-]/g, '');
  return validateField(normalized, {
    required: required ? 'Phone number is required.' : false,
    pattern: {
      value: BD_PHONE_REGEX,
      message: 'Enter a valid BD mobile number (e.g. 017XXXXXXXX or +88017XXXXXXXX).',
    },
  });
}

export function getPasswordStrength(password: string): {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  hint: string;
} {
  if (!password) return { score: 0, label: 'Empty', hint: 'Use at least 8 characters.' };
  let score = 0;
  if (password.length >= 8) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  const clamped = Math.min(4, score) as 0 | 1 | 2 | 3 | 4;
  if (clamped <= 1) return { score: clamped, label: 'Weak', hint: 'Add uppercase, numbers, or symbols.' };
  if (clamped === 2) return { score: 2, label: 'Fair', hint: 'Add a number or special character.' };
  if (clamped === 3) return { score: 3, label: 'Good', hint: 'Strong enough for account security.' };
  return { score: 4, label: 'Strong', hint: 'Excellent password strength.' };
}
