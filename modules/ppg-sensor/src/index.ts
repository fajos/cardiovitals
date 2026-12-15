import { requireOptionalNativeModule, EventSubscription } from 'expo-modules-core';

export interface PpgFrameEvent {
  red: number;
  green: number;
  blue: number;
  timestamp: number;
}

export interface PpgErrorEvent {
  message: string;
}

interface NativePpgSensorModule {
  start: () => Promise<boolean>;
  stop: () => Promise<void>;
  addListener: (eventName: string, listener: (event: any) => void) => EventSubscription;
}

const NativePpgSensor = requireOptionalNativeModule<NativePpgSensorModule>('PpgSensor');

export function isNativePpgAvailable(): boolean {
  return NativePpgSensor !== null && typeof NativePpgSensor.start === 'function';
}

export async function startNativePpg(): Promise<boolean> {
  if (!NativePpgSensor) {
    throw new Error('PpgSensor native module is not linked in this build.');
  }
  return NativePpgSensor.start();
}

export async function stopNativePpg(): Promise<void> {
  if (!NativePpgSensor) return;
  try {
    await NativePpgSensor.stop();
  } catch {
    // Ignore teardown errors
  }
}

export function addPpgFrameListener(
  listener: (frame: PpgFrameEvent) => void
): EventSubscription | null {
  if (!NativePpgSensor) return null;
  return NativePpgSensor.addListener('onPpgFrame', listener);
}

export function addPpgErrorListener(
  listener: (err: PpgErrorEvent) => void
): EventSubscription | null {
  if (!NativePpgSensor) return null;
  return NativePpgSensor.addListener('onPpgError', listener);
}
