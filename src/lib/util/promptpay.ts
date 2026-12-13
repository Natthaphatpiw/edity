/**
 * The text inside a PromptPay QR for someone's own account (a creator's invoice). Payments to
 * Edity get theirs from the server; this follows the same rules (edity_backend/src/lib/promptpay.ts).
 */
const tlv = (tag: string, value: string) => `${tag}${String(value.length).padStart(2, "0")}${value}`;

/** CRC-16/CCITT-FALSE, as the EMVCo QR spec asks */
function crc16(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/** null when the id is not a mobile number (10 digits), a tax or national id (13) or an e-wallet (15) */
export function promptPayPayload(id: string, amountThb: number): string | null {
  const digits = id.replace(/\D/g, "");
  const [tag, value] = /^0\d{9}$/.test(digits) ? ["01", `0066${digits.slice(1)}`] : /^\d{13}$/.test(digits) ? ["02", digits] : /^\d{15}$/.test(digits) ? ["03", digits] : [null, ""];
  if (!tag || !(amountThb > 0)) return null;
  const body = `${tlv("00", "01")}${tlv("01", "12")}${tlv("29", tlv("00", "A000000677010111") + tlv(tag, value))}${tlv("53", "764")}${tlv("54", amountThb.toFixed(2))}${tlv("58", "TH")}6304`;
  return body + crc16(body);
}
