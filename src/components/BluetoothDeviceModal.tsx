import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  Platform,
  PermissionsAndroid,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useHealth } from '../context/HealthContext';
import { useTheme } from '../context/ThemeContext';
import {
  BLE_BLOOD_PRESSURE_SERVICE,
  BLE_BLOOD_PRESSURE_MEASUREMENT,
  BLE_HEART_RATE_SERVICE,
  BLE_HEART_RATE_MEASUREMENT,
  parseBleBloodPressure,
  parseBleHeartRate,
  ParsedBleBloodPressure,
} from '../utils/bleParsers';

interface BluetoothDeviceModalProps {
  onClose: () => void;
}

interface DiscoveredDevice {
  id: string;
  name: string;
  rssi: number | null;
  raw: any;
}

const KNOWN_MEDICAL_NAME_PATTERNS = [
  'omron',
  'hem-',
  'blesmart',
  'beurer',
  'a&d',
  'ua-651',
  'ua-652',
  'ua-1200',
  'qardio',
  'withings',
  'bpm',
  'ihealth',
  'microlife',
  'rossmax',
  'yuwell',
  'polar',
  'garmin',
  'wahoo',
  'coospo',
  'hrm',
  'heart',
  'pulse',
  'blood',
  'cuff',
  'bp ',
  'bp-',
  'bp_',
];

function isLikelyMedicalMonitor(device: any): boolean {
  const serviceUUIDs: string[] = Array.isArray(device?.serviceUUIDs) ? device.serviceUUIDs : [];
  const hasMedicalService = serviceUUIDs.some((u) => {
    const lower = String(u).toLowerCase();
    return lower.includes('1810') || lower.includes('180d');
  });
  if (hasMedicalService) return true;

  const rawName = String(device?.name || device?.localName || '').toLowerCase();
  if (!rawName) return false;
  return KNOWN_MEDICAL_NAME_PATTERNS.some((p) => rawName.includes(p));
}

export const BluetoothDeviceModal: React.FC<BluetoothDeviceModalProps> = ({ onClose }) => {
  const { colors, isDark } = useTheme();
  const { addBPRecord, addHRRecord } = useHealth();

  const [scanning, setScanning] = useState(false);
  const [showAllBle, setShowAllBle] = useState(false);
  const [connectingId, setConnectingId] = useState<string | null>(null);
  const [connectedDevice, setConnectedDevice] = useState<DiscoveredDevice | null>(null);
  const [devices, setDevices] = useState<DiscoveredDevice[]>([]);
  const [statusMessage, setStatusMessage] = useState(
    'Turn on your Bluetooth Blood Pressure Cuff (Omron, Beurer, Withings, etc.) or Heart Rate Monitor and tap Scan.'
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [receivedBp, setReceivedBp] = useState<ParsedBleBloodPressure | null>(null);
  const [receivedHr, setReceivedHr] = useState<number | null>(null);

  const bleManagerRef = useRef<any>(null);
  const subscriptionsRef = useRef<any[]>([]);
  const scanTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showAllBleRef = useRef(false);
  showAllBleRef.current = showAllBle;

  const getBleManager = () => {
    if (Platform.OS === 'web') return null;
    if (!bleManagerRef.current) {
      try {
        // Lazy require so web & Expo Go do not crash on import
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const { BleManager } = require('react-native-ble-plx');
        bleManagerRef.current = new BleManager();
      } catch {
        return null;
      }
    }
    return bleManagerRef.current;
  };

  const cleanupBle = async () => {
    try {
      if (scanTimerRef.current) {
        clearTimeout(scanTimerRef.current);
        scanTimerRef.current = null;
      }
      subscriptionsRef.current.forEach((s) => s?.remove?.());
      subscriptionsRef.current = [];
      if (bleManagerRef.current) {
        bleManagerRef.current.stopDeviceScan();
        if (connectedDevice?.raw) {
          await connectedDevice.raw.cancelConnection().catch(() => {});
        }
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    return () => {
      cleanupBle();
      try {
        bleManagerRef.current?.destroy?.();
      } catch {
        // ignore
      }
    };
  }, []);

  const requestAndroidBlePermissions = async (): Promise<boolean> => {
    if (Platform.OS !== 'android') return true;
    try {
      const apiLevel = typeof Platform.Version === 'number' ? Platform.Version : parseInt(String(Platform.Version), 10);
      if (apiLevel >= 31) {
        const res = await PermissionsAndroid.requestMultiple([
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        ]);
        return (
          res[PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN] === PermissionsAndroid.RESULTS.GRANTED &&
          res[PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT] === PermissionsAndroid.RESULTS.GRANTED
        );
      } else {
        const res = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION
        );
        return res === PermissionsAndroid.RESULTS.GRANTED;
      }
    } catch {
      return false;
    }
  };

  const handleStartScan = async () => {
    setErrorMsg(null);
    setDevices([]);
    setReceivedBp(null);
    setReceivedHr(null);

    if (Platform.OS === 'web') {
      setErrorMsg('Bluetooth medical device sync requires the mobile app.');
      return;
    }

    const manager = getBleManager();
    if (!manager) {
      setErrorMsg('Bluetooth hardware is not available on this device.');
      return;
    }

    const permitted = await requestAndroidBlePermissions();
    if (!permitted) {
      setErrorMsg('Bluetooth and Location permissions are required to discover nearby monitors.');
      return;
    }

    // Wait briefly for CoreBluetooth / Android BLE adapter to reach PoweredOn state
    try {
      const bleState: string = await new Promise((resolve) => {
        let settled = false;
        const done = (st: string) => {
          if (!settled) {
            settled = true;
            resolve(st);
          }
        };
        const sub = manager.onStateChange((state: string) => {
          if (state !== 'Unknown' && state !== 'Resetting') {
            sub?.remove?.();
            done(state);
          }
        }, true);
        setTimeout(() => {
          sub?.remove?.();
          done('Timeout');
        }, 3000);
      });

      if (bleState === 'PoweredOff') {
        setErrorMsg('Bluetooth is turned OFF. Please enable Bluetooth in your device settings and try again.');
        return;
      }
      if (bleState === 'Unauthorized') {
        setErrorMsg('Bluetooth permission was denied. Enable Bluetooth access for CardioVitals Pro in Settings.');
        return;
      }
      if (bleState === 'Unsupported') {
        setErrorMsg('Bluetooth Low Energy (BLE) is not supported on this device.');
        return;
      }
    } catch {
      // Proceed to scan attempt if state query fails
    }

    setScanning(true);
    setStatusMessage(
      showAllBle
        ? 'Scanning all nearby Bluetooth LE devices...'
        : 'Scanning for Blood Pressure Cuffs (0x1810) & Heart Rate Monitors (0x180D)...'
    );

    // 1. First check if any BP or HR monitor is already connected to iOS/Android
    try {
      const alreadyConnected = await manager.connectedDevices([
        BLE_BLOOD_PRESSURE_SERVICE,
        BLE_HEART_RATE_SERVICE,
      ]);
      if (Array.isArray(alreadyConnected) && alreadyConnected.length > 0) {
        setDevices(
          alreadyConnected.map((d: any) => ({
            id: d.id,
            name: d.name || d.localName || 'Connected BLE Monitor',
            rssi: d.rssi ?? null,
            raw: d,
          }))
        );
      }
    } catch {
      // ignore connectedDevices lookup failures
    }

    // 2. Broad BLE scan (null UUID filter) so cuffs that only advertise their name (e.g. Omron/Beurer) are discovered
    try {
      let discoveredCount = 0;
      manager.startDeviceScan(
        null,
        { allowDuplicates: false },
        (error: any, device: any) => {
          if (error) {
            setScanning(false);
            setErrorMsg(error.message || 'Bluetooth scan error. Make sure Bluetooth is turned ON.');
            return;
          }
          if (!device) return;
          const displayName = device.name || device.localName;
          const matchesMedical = isLikelyMedicalMonitor(device);
          if (!showAllBleRef.current && !matchesMedical) return;
          if (showAllBleRef.current && !displayName && !matchesMedical) return;

          discoveredCount += 1;
          setDevices((prev) => {
            if (prev.some((d) => d.id === device.id)) return prev;
            return [
              ...prev,
              {
                id: device.id,
                name: displayName || 'BLE Medical Monitor',
                rssi: device.rssi ?? null,
                raw: device,
              },
            ];
          });
        }
      );

      // Stop scan automatically after 15 seconds
      if (scanTimerRef.current) clearTimeout(scanTimerRef.current);
      scanTimerRef.current = setTimeout(() => {
        try {
          manager.stopDeviceScan();
        } catch {
          // ignore
        }
        setScanning(false);
        if (discoveredCount === 0) {
          setStatusMessage(
            'No monitors found. Make sure your cuff is awake or in Bluetooth pairing mode, or enable "Show all nearby Bluetooth LE devices" below.'
          );
        }
      }, 15000);
    } catch (e: any) {
      setScanning(false);
      setErrorMsg(e?.message || 'Unable to start Bluetooth scan.');
    }
  };

  const handleConnect = async (item: DiscoveredDevice) => {
    const manager = getBleManager();
    if (!manager) return;

    try {
      if (scanTimerRef.current) {
        clearTimeout(scanTimerRef.current);
        scanTimerRef.current = null;
      }
      manager.stopDeviceScan();
      setScanning(false);
      setConnectingId(item.id);
      setErrorMsg(null);
      setStatusMessage(`Connecting to ${item.name}...`);

      const device = await item.raw.connect();
      await device.discoverAllServicesAndCharacteristics();
      setConnectedDevice({ ...item, raw: device });
      setConnectingId(null);

      const services = await device.services();
      let subscribedCount = 0;

      for (const svc of services) {
        const uuid = svc.uuid.toLowerCase();
        if (uuid.includes('1810')) {
          const chars = await svc.characteristics();
          const bpChar = chars.find((c: any) => c.uuid.toLowerCase().includes('2a35'));
          const charUuid = bpChar ? bpChar.uuid : BLE_BLOOD_PRESSURE_MEASUREMENT;
          const sub = device.monitorCharacteristicForService(
            svc.uuid,
            charUuid,
            (err: any, char: any) => {
              if (err || !char?.value) return;
              const parsed = parseBleBloodPressure(char.value);
              if (parsed) {
                setReceivedBp(parsed);
                setStatusMessage('Received real Blood Pressure reading from monitor!');
              }
            }
          );
          subscriptionsRef.current.push(sub);
          subscribedCount += 1;
        }

        if (uuid.includes('180d')) {
          const chars = await svc.characteristics();
          const hrChar = chars.find((c: any) => c.uuid.toLowerCase().includes('2a37'));
          const charUuid = hrChar ? hrChar.uuid : BLE_HEART_RATE_MEASUREMENT;
          const sub = device.monitorCharacteristicForService(
            svc.uuid,
            charUuid,
            (err: any, char: any) => {
              if (err || !char?.value) return;
              const bpm = parseBleHeartRate(char.value);
              if (bpm !== null) {
                setReceivedHr(bpm);
                setStatusMessage('Receiving live Heart Rate from Bluetooth sensor!');
              }
            }
          );
          subscriptionsRef.current.push(sub);
          subscribedCount += 1;
        }
      }

      if (subscribedCount > 0) {
        setStatusMessage(
          `Connected to ${item.name}. Start a measurement on your device to receive live data.`
        );
      } else {
        setStatusMessage(
          `Connected to ${item.name}, but it does not expose standard Blood Pressure (0x1810) or Heart Rate (0x180D) GATT services.`
        );
      }
    } catch (e: any) {
      setConnectingId(null);
      setErrorMsg(e?.message || `Failed to connect to ${item.name}.`);
    }
  };

  const handleSaveBp = () => {
    if (!receivedBp) return;
    addBPRecord({
      timestamp: new Date().toISOString(),
      systolic: receivedBp.systolic,
      diastolic: receivedBp.diastolic,
      pulse: receivedBp.pulse ?? receivedHr ?? 72,
      arm: 'left',
      position: 'sitting',
      tags: ['Bluetooth Cuff'],
      notes: `Synced from ${connectedDevice?.name || 'BLE Monitor'}`,
    });
    handleClose();
  };

  const handleSaveHr = () => {
    if (!receivedHr) return;
    addHRRecord({
      timestamp: new Date().toISOString(),
      bpm: receivedHr,
      context: 'resting',
      method: 'sensor',
      notes: `Synced from ${connectedDevice?.name || 'BLE Heart Rate Monitor'}`,
    });
    handleClose();
  };

  const handleClose = async () => {
    await cleanupBle();
    onClose();
  };

  return (
    <Modal visible={true} transparent={true} animationType="slide">
      <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
        <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
          {/* Header */}
          <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
            <View style={styles.headerLeft}>
              <View style={[styles.iconCircle, { backgroundColor: isDark ? '#0c4a6e' : '#e0f2fe' }]}>
                <Ionicons name="bluetooth" size={20} color="#38bdf8" />
              </View>
              <View>
                <Text style={[styles.headerTitle, { color: colors.text }]}>Bluetooth Medical Sync</Text>
                <Text style={[styles.headerSub, { color: colors.textMuted }]}>BLE Blood Pressure Cuffs & HR Monitors</Text>
              </View>
            </View>
            <TouchableOpacity onPress={handleClose} style={[styles.closeBtn, { backgroundColor: colors.cardAlt }]}>
              <Ionicons name="close" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
            {errorMsg && (
              <View style={[styles.errorBanner, { backgroundColor: isDark ? '#450a0a' : '#fef2f2', borderColor: isDark ? '#7f1d1d' : '#fecaca' }]}>
                <Ionicons name="alert-circle" size={16} color="#ef4444" />
                <Text style={[styles.errorText, { color: isDark ? '#fca5a5' : '#b91c1c' }]}>{errorMsg}</Text>
              </View>
            )}

            <View style={[styles.statusCard, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}>
              <Text style={[styles.statusText, { color: colors.textSecondary }]}>{statusMessage}</Text>
            </View>

            {/* Received Blood Pressure Card */}
            {receivedBp && (
              <View style={[styles.readingCard, { backgroundColor: isDark ? '#052e16' : '#ecfdf5', borderColor: isDark ? '#166534' : '#a7f3d0' }]}>
                <Text style={[styles.readingLabel, { color: isDark ? '#6ee7b7' : '#047857' }]}>INCOMING BLOOD PRESSURE</Text>
                <Text style={[styles.readingValue, { color: colors.text }]}>
                  {receivedBp.systolic}/{receivedBp.diastolic} <Text style={[styles.readingUnit, { color: colors.textMuted }]}>mmHg</Text>
                </Text>
                {receivedBp.pulse ? (
                  <Text style={[styles.readingMeta, { color: colors.textSecondary }]}>Pulse: {receivedBp.pulse} BPM · MAP: {receivedBp.map} mmHg</Text>
                ) : null}
                <TouchableOpacity style={styles.saveReadingBtn} onPress={handleSaveBp}>
                  <Ionicons name="checkmark-circle" size={18} color="#ffffff" />
                  <Text style={styles.saveReadingText}>Save BP Reading to Journal</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Received Heart Rate Card */}
            {receivedHr !== null && !receivedBp && (
              <View style={[styles.readingCard, { backgroundColor: isDark ? '#052e16' : '#ecfdf5', borderColor: isDark ? '#166534' : '#a7f3d0' }]}>
                <Text style={[styles.readingLabel, { color: isDark ? '#6ee7b7' : '#047857' }]}>LIVE BLUETOOTH HEART RATE</Text>
                <Text style={[styles.readingValue, { color: colors.text }]}>
                  {receivedHr} <Text style={[styles.readingUnit, { color: colors.textMuted }]}>BPM</Text>
                </Text>
                <TouchableOpacity style={styles.saveReadingBtn} onPress={handleSaveHr}>
                  <Ionicons name="checkmark-circle" size={18} color="#ffffff" />
                  <Text style={styles.saveReadingText}>Save Heart Rate</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Scan Button */}
            {!connectedDevice && (
              <>
                <TouchableOpacity
                  style={[styles.scanBtn, scanning && styles.scanBtnDisabled]}
                  onPress={handleStartScan}
                  disabled={scanning}
                  activeOpacity={0.8}
                >
                  {scanning ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <Ionicons name="search" size={18} color="#ffffff" />
                  )}
                  <Text style={styles.scanBtnText}>
                    {scanning ? 'Scanning Nearby Monitors...' : 'Scan for BLE Monitors'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.filterToggleBtn,
                    { backgroundColor: colors.cardAlt, borderColor: colors.border },
                  ]}
                  onPress={() => setShowAllBle((v) => !v)}
                  activeOpacity={0.75}
                >
                  <Ionicons
                    name={showAllBle ? 'checkbox' : 'square-outline'}
                    size={16}
                    color={showAllBle ? '#0284c7' : colors.textMuted}
                  />
                  <Text style={[styles.filterToggleText, { color: colors.textSecondary }]}>
                    Show all nearby Bluetooth LE devices (for unlisted brands)
                  </Text>
                </TouchableOpacity>
              </>
            )}

            {/* Discovered Devices List */}
            {devices.length > 0 && (
              <View style={styles.devicesSection}>
                <Text style={[styles.sectionTitle, { color: colors.textFaint }]}>DISCOVERED DEVICES ({devices.length})</Text>
                {devices.map((dev) => (
                  <TouchableOpacity
                    key={dev.id}
                    style={[styles.deviceRow, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}
                    onPress={() => handleConnect(dev)}
                    disabled={connectingId !== null}
                  >
                    <View style={styles.deviceLeft}>
                      <Ionicons name="hardware-chip-outline" size={20} color="#38bdf8" />
                      <View>
                        <Text style={[styles.deviceName, { color: colors.text }]}>{dev.name}</Text>
                        <Text style={[styles.deviceMeta, { color: colors.textMuted }]}>
                          Signal: {dev.rssi !== null ? `${dev.rssi} dBm` : 'Nearby'}
                        </Text>
                      </View>
                    </View>
                    {connectingId === dev.id ? (
                      <ActivityIndicator size="small" color="#38bdf8" />
                    ) : (
                      <Text style={styles.connectText}>Connect</Text>
                    )}
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <View style={[styles.compatBox, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}>
              <Text style={[styles.compatTitle, { color: colors.text }]}>Supported Medical Profiles</Text>
              <Text style={[styles.compatDesc, { color: colors.textMuted }]}>
                • Standard Bluetooth Blood Pressure Service (0x1810) — Omron, Beurer, A&D, Qardio, Withings{'\n'}
                • Standard Bluetooth Heart Rate Service (0x180D) — Polar, Garmin, Wahoo, Coospo straps & watches
              </Text>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '85%',
    paddingBottom: 24,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#e0f2fe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  headerSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
  },
  body: {
    padding: 20,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 10,
    padding: 12,
    gap: 8,
    marginBottom: 12,
  },
  errorText: {
    fontSize: 12,
    color: '#b91c1c',
    flex: 1,
    lineHeight: 17,
  },
  statusCard: {
    backgroundColor: '#f0f9ff',
    borderWidth: 1,
    borderColor: '#bae6fd',
    borderRadius: 12,
    padding: 14,
    marginBottom: 14,
  },
  statusText: {
    fontSize: 12,
    color: '#0369a1',
    lineHeight: 18,
  },
  readingCard: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    marginBottom: 14,
  },
  readingLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#047857',
    letterSpacing: 0.5,
  },
  readingValue: {
    fontSize: 34,
    fontWeight: '900',
    color: '#065f46',
    marginVertical: 6,
  },
  readingUnit: {
    fontSize: 14,
    fontWeight: '700',
  },
  readingMeta: {
    fontSize: 12,
    color: '#047857',
    marginBottom: 12,
  },
  saveReadingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#059669',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    gap: 6,
  },
  saveReadingText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  scanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0284c7',
    paddingVertical: 13,
    borderRadius: 12,
    gap: 8,
    marginBottom: 16,
  },
  scanBtnDisabled: {
    opacity: 0.75,
  },
  filterToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 14,
  },
  filterToggleText: {
    fontSize: 11.5,
    fontWeight: '600',
    flex: 1,
  },
  scanBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  devicesSection: {
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748b',
    marginBottom: 8,
    letterSpacing: 0.5,
  },
  deviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
  },
  deviceLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  deviceName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
  },
  deviceMeta: {
    fontSize: 11,
    color: '#64748b',
  },
  connectText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0284c7',
  },
  compatBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  compatTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 6,
  },
  compatDesc: {
    fontSize: 11,
    color: '#64748b',
    lineHeight: 17,
  },
});
