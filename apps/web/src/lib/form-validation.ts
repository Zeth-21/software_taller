export interface PasswordRuleResult {
  id: 'length' | 'upper' | 'lower' | 'number' | 'special';
  label: string;
  met: boolean;
}

export interface PasswordStrengthEvaluation {
  rules: PasswordRuleResult[];
  score: number; // 0..5
  level: 'empty' | 'weak' | 'fair' | 'good' | 'strong';
  label: string;
  isValid: boolean;
}

export function evaluatePasswordStrength(password: string): PasswordStrengthEvaluation {
  const rules: PasswordRuleResult[] = [
    { id: 'length', label: 'Mínimo 8 caracteres', met: password.length >= 8 },
    { id: 'upper', label: 'Una mayúscula (A-Z)', met: /[A-Z]/.test(password) },
    { id: 'lower', label: 'Una minúscula (a-z)', met: /[a-z]/.test(password) },
    { id: 'number', label: 'Un número (0-9)', met: /\d/.test(password) },
    { id: 'special', label: 'Un símbolo (!@#$%)', met: /[^A-Za-z0-9]/.test(password) },
  ];

  const score = rules.filter((r) => r.met).length;
  const isValid = score === rules.length;

  if (password.length === 0) {
    return { rules, score: 0, level: 'empty', label: 'Sin contraseña', isValid: false };
  }
  if (score <= 2) {
    return { rules, score, level: 'weak', label: 'Débil', isValid };
  }
  if (score === 3) {
    return { rules, score, level: 'fair', label: 'Media', isValid };
  }
  if (score === 4) {
    return { rules, score, level: 'good', label: 'Buena', isValid };
  }
  return { rules, score, level: 'strong', label: 'Muy segura', isValid };
}

export function sanitizeDniInput(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 8);
}

export function sanitizePeruvianPhoneInput(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 9);
}

export function isValidDni(dni: string): boolean {
  return /^\d{8}$/.test(dni);
}

export function isValidPeruvianPhone(phone: string): boolean {
  return /^9\d{8}$/.test(phone);
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}
