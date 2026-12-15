// Standard Bluetooth SIG GATT UUIDs
export const BLE_BLOOD_PRESSURE_SERVICE = '00001810-0000-1000-8000-00805f9b34fb';
export const BLE_BLOOD_PRESSURE_MEASUREMENT = '00002a35-0000-1000-8000-00805f9b34fb';
export const BLE_HEART_RATE_SERVICE = '0000180d-0000-1000-8000-00805f9b34fb';
export const BLE_HEART_RATE_MEASUREMENT = '00002a37-0000-1000-8000-00805f9b34fb';

export interface ParsedBleBloodPressure {
  systolic: number; // mmHg
  diastolic: number; // mmHg
  map: number; // mmHg
  pulse?: number; // BPM
  unit: 'mmHg' | 'kPa';
}

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/[^A-Za-z0-9+/]/g, '');
  const len = clean.length;
  const bytes: number[] = [];

  for (let i = 0; i < len; i += 4) {
    const c1 = BASE64_CHARS.indexOf(clean[i]);
    const c2 = BASE64_CHARS.indexOf(clean[i + 1]);
    const c3 = i + 2 < len ? BASE64_CHARS.indexOf(clean[i + 2]) : -1;
    const c4 = i + 3 < len ? BASE64_CHARS.indexOf(clean[i + 3]) : -1;

    if (c1 < 0 || c2 < 0) break;
    bytes.push((c1 << 2) | (c2 >> 4));
    if (c3 >= 0) bytes.push(((c2 & 15) << 4) | (c3 >> 2));
    if (c4 >= 0) bytes.push(((c3 & 3) << 6) | c4);
  }
  return new Uint8Array(bytes);
}

/**
 * Decodes an IEEE-11073 16-bit SFLOAT (little-endian) used by Bluetooth GATT
 * Blood Pressure Measurement characteristic (0x2A35).
 */
export function decodeSFloat(lowByte: number, highByte: number): number {
  const raw = (highByte << 8) | lowByte;
  let mantissa = raw & 0x0fff;
  let exponent = (raw >> 12) & 0x000f;

  // Signed 12-bit mantissa
  if (mantissa >= 0x0800) {
    mantissa = mantissa - 0x1000;
  }
  // Signed 4-bit exponent
  if (exponent >= 0x0008) {
    exponent = exponent - 0x0010;
  }

  return mantissa * Math.pow(10, exponent);
}

/**
 * Parses Bluetooth SIG Blood Pressure Measurement (UUID 0x2A35)
 */
export function parseBleBloodPressure(base64Value: string): ParsedBleBloodPressure | null {
  const bytes = base64ToBytes(base64Value);
  if (bytes.length < 7) return null;

  const flags = bytes[0];
  const isKpa = (flags & 0x01) !== 0;
  const hasTimestamp = (flags & 0x02) !== 0;
  const hasPulseRate = (flags & 0x04) !== 0;

  let systolic = decodeSFloat(bytes[1], bytes[2]);
  let diastolic = decodeSFloat(bytes[3], bytes[4]);
  let map = decodeSFloat(bytes[5], bytes[6]);

  if (isKpa) {
    // 1 kPa = 7.50062 mmHg
    systolic *= 7.50062;
    diastolic *= 7.50062;
    map *= 7.50062;
  }

  let offset = 7;
  if (hasTimestamp) {
    offset += 7; // Year(2), Month(1), Day(1), Hour(1), Min(1), Sec(1)
  }

  let pulse: number | undefined;
  if (hasPulseRate && bytes.length >= offset + 2) {
    const decodedPulse = decodeSFloat(bytes[offset], bytes[offset + 1]);
    if (decodedPulse > 20 && decodedPulse < 250) {
      pulse = Math.round(decodedPulse);
    }
  }

  const sysRounded = Math.round(systolic);
  const diaRounded = Math.round(diastolic);
  if (sysRounded < 40 || sysRounded > 300 || diaRounded < 20 || diaRounded > 200) {
    return null;
  }

  return {
    systolic: sysRounded,
    diastolic: diaRounded,
    map: Math.round(map),
    pulse,
    unit: isKpa ? 'kPa' : 'mmHg',
  };
}

/**
 * Parses Bluetooth SIG Heart Rate Measurement (UUID 0x2A37)
 */
export function parseBleHeartRate(base64Value: string): number | null {
  const bytes = base64ToBytes(base64Value);
  if (bytes.length < 2) return null;

  const flags = bytes[0];
  const isUint16 = (flags & 0x01) !== 0;

  let bpm: number;
  if (isUint16 && bytes.length >= 3) {
    bpm = bytes[1] | (bytes[2] << 8);
  } else {
    bpm = bytes[1];
  }

  if (bpm < 30 || bpm > 240) return null;
  return bpm;
}
