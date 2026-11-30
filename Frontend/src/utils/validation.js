// Şifre kuralı — Backend/Security/PasswordPolicy.cs ile aynı tutulmalı.
export const PASSWORD_MIN_LENGTH = 8;

export const PASSWORD_RULE_TEXT = `En az ${PASSWORD_MIN_LENGTH} karakter, bir büyük harf ve bir rakam`;

const hasUppercase = (value) => [...value].some((ch) => ch !== ch.toLowerCase() && ch === ch.toUpperCase());

/** Kural ihlal edildiyse Türkçe hata mesajı, aksi halde null döner. */
export function validatePassword(password) {
  if (!password) return 'Şifre gerekli';
  if (password.length < PASSWORD_MIN_LENGTH) return `Şifre en az ${PASSWORD_MIN_LENGTH} karakter olmalı`;
  if (!hasUppercase(password)) return 'Şifre en az bir büyük harf içermeli';
  if (!/[0-9]/.test(password)) return 'Şifre en az bir rakam içermeli';
  return null;
}

export function normalizeEmail(email) {
  return (email ?? '').trim().toLowerCase();
}

export function isValidEmail(email) {
  const at = email.indexOf('@');
  return at > 0 && at === email.lastIndexOf('@') && email.indexOf('.', at) > at + 1 && !email.endsWith('.');
}
