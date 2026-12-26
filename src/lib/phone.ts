/**
 * Indian mobile numbers, the same rules as the API (app/core/phone.py), so a
 * number typed any usual way reaches Supabase and the API in one form.
 */

/** "+919876543210" from "98765 43210", "098765-43210" or "+91 98765 43210"; null otherwise. */
export function indiaMobile(input: string): string | null {
  let digits = input.replace(/\D/g, '')
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2)
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1)
  return digits.length === 10 && '6789'.includes(digits[0] ?? '') ? `+91${digits}` : null
}

/** "+91 98765 43210" for showing; anything else as it is. */
export function showPhone(phone: string): string {
  const mobile = indiaMobile(phone)
  return mobile ? `+91 ${mobile.slice(3, 8)} ${mobile.slice(8)}` : phone
}
