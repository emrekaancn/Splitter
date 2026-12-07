// IBAN yardımcıları — doğrulamanın asıl yeri backend (Services/Iban.cs).

export const normalizeIban = (value) => String(value ?? '').replace(/\s/g, '').toUpperCase();

/** Yazarken 4'lü gruplar halinde biçimlendirir: "TR12 0006 ..." */
export const formatIbanInput = (value) => normalizeIban(value)
  .replace(/[^A-Z0-9]/g, '')
  .slice(0, 34)
  .replace(/(.{4})/g, '$1 ')
  .trim();
