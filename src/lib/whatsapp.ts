import { toDialled } from "./phone";

/**
 * Opens WhatsApp with a message ready to send. A number that isn't clearly a mobile
 * number in India or one with its country's code is left out, and WhatsApp then asks whom
 * to send it to. A guess could send a private link to a stranger.
 */
export function whatsAppLink(phone: string, message: string): string {
  const text = encodeURIComponent(message);
  return `https://wa.me/${internationalDigits(phone) ?? ""}?text=${text}`;
}

function internationalDigits(phone: string): string | null {
  const dialled = toDialled(phone);
  const abroad = /^(?:\+|00)([1-9]\d+)$/.exec(dialled)?.[1];
  if (abroad) return abroad;
  const indian = /^0?([6-9]\d{9})$/.exec(dialled)?.[1];
  return indian ? `91${indian}` : null;
}
