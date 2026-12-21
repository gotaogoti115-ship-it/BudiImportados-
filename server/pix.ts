import QRCode from 'qrcode';
import type { PixKeyType } from '../src/types.ts';

function emvField(id: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${id}${len}${value}`;
}

function sanitizeAscii(input: string, maxLen: number): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen)
    .toUpperCase();
}

export function normalizePixKeyForEmv(rawKey: string, keyType: PixKeyType): string {
  const trimmed = rawKey.trim();
  if (keyType === 'phone') {
    const digits = trimmed.replace(/\D/g, '');
    if (digits.startsWith('55') && digits.length >= 12) return `+${digits}`;
    return `+55${digits}`;
  }
  if (keyType === 'cpf' || keyType === 'cnpj') {
    return trimmed.replace(/\D/g, '');
  }
  return trimmed;
}

/**
 * CRC16-CCITT (polynomial 0x1021, initial 0xFFFF) required by Banco Central BR Code PIX spec.
 */
function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export interface StaticPixPayloadResult {
  copyPaste: string;
  qrCodeBase64?: string;
  normalizedKey: string;
}

/**
 * Generates a real, standards-compliant static EMV BR Code PIX payload and PNG QR Code.
 */
export async function buildStaticPixPayload(params: {
  pixKey: string;
  pixKeyType: PixKeyType;
  receiverName: string;
  city: string;
  amount: number;
  txid: string;
}): Promise<StaticPixPayloadResult> {
  const normalizedKey = normalizePixKeyForEmv(params.pixKey, params.pixKeyType);
  const merchantName = sanitizeAscii(params.receiverName || 'DIBES IMPORTADOS', 25) || 'DIBES IMPORTADOS';
  const merchantCity = sanitizeAscii(params.city || 'SAO PAULO', 15) || 'SAO PAULO';
  const cleanTxid = params.txid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 25) || '***';
  const formattedAmount = params.amount.toFixed(2);

  const gui = emvField('00', 'br.gov.bcb.pix');
  const keyField = emvField('01', normalizedKey);
  const merchantAccountInfo = emvField('26', `${gui}${keyField}`);
  const additionalData = emvField('62', emvField('05', cleanTxid));

  const withoutCrc = [
    emvField('00', '01'),
    emvField('01', '11'),
    merchantAccountInfo,
    emvField('52', '0000'),
    emvField('53', '986'),
    emvField('54', formattedAmount),
    emvField('58', 'BR'),
    emvField('59', merchantName),
    emvField('60', merchantCity),
    additionalData,
    '6304',
  ].join('');

  const crc = crc16Ccitt(withoutCrc);
  const copyPaste = `${withoutCrc}${crc}`;

  let qrCodeBase64: string | undefined;
  try {
    qrCodeBase64 = await QRCode.toDataURL(copyPaste, {
      width: 320,
      margin: 2,
      color: { dark: '#09090B', light: '#FFFFFF' },
    });
  } catch {
    qrCodeBase64 = undefined;
  }

  return { copyPaste, qrCodeBase64, normalizedKey };
}
