import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  Alert,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useHealth } from '../context/HealthContext';
import { BP_STAGES, exportRecordsToCSVNative } from '../utils/healthCalculations';
import { generateAndSharePdfReport } from '../utils/pdfReportGenerator';
import { BPStage } from '../types';

interface MedicalReportModalProps {
  onClose: () => void;
}

export const MedicalReportModal: React.FC<MedicalReportModalProps> = ({ onClose }) => {
  const {
    bpRecords,
    bsRecords,
    cholesterolRecords,
    weightRecords,
    medications,
    userProfile,
  } = useHealth();
  const [range, setRange] = useState<'7d' | '30d' | '90d' | 'all'>('30d');
  const [exportingPdf, setExportingPdf] = useState(false);

  const now = new Date();
  const filteredBP = bpRecords.filter((r) => {
    const diffDays = (now.getTime() - new Date(r.timestamp).getTime()) / (1000 * 60 * 60 * 24);
    if (range === '7d') return diffDays <= 7;
    if (range === '30d') return diffDays <= 30;
    if (range === '90d') return diffDays <= 90;
    return true;
  });

  // Calculate statistics
  const count = filteredBP.length;
  const sysSum = filteredBP.reduce((acc, r) => acc + r.systolic, 0);
  const diaSum = filteredBP.reduce((acc, r) => acc + r.diastolic, 0);
  const pulseSum = filteredBP.reduce((acc, r) => acc + r.pulse, 0);

  const avgSys = count ? Math.round(sysSum / count) : 0;
  const avgDia = count ? Math.round(diaSum / count) : 0;
  const avgPulse = count ? Math.round(pulseSum / count) : 0;

  const minSys = count ? Math.min(...filteredBP.map((r) => r.systolic)) : 0;
  const maxSys = count ? Math.max(...filteredBP.map((r) => r.systolic)) : 0;
  const minDia = count ? Math.min(...filteredBP.map((r) => r.diastolic)) : 0;
  const maxDia = count ? Math.max(...filteredBP.map((r) => r.diastolic)) : 0;

  const meanArterialPressure = avgDia + Math.round((avgSys - avgDia) / 3);
  const pulsePressure = avgSys - avgDia;

  // Stage distribution
  const stageCounts: Record<BPStage, number> = {
    hypotension: 0,
    normal: 0,
    elevated: 0,
    stage1: 0,
    stage2: 0,
    crisis: 0,
  };
  filteredBP.forEach((r) => {
    if (stageCounts[r.stage] !== undefined) stageCounts[r.stage]++;
  });

  const latestWeight = weightRecords[0];
  const currentBmi = latestWeight ? latestWeight.bmi : 24.2;

  const handleSharePdfReport = async () => {
    setExportingPdf(true);
    try {
      await generateAndSharePdfReport({
        rangeLabel: range === 'all' ? 'All Recorded Data' : `Last ${range.toUpperCase()}`,
        userProfile,
        bpRecords: filteredBP,
        bsRecords,
        cholesterolRecords,
        weightRecords,
        medications,
      });
    } catch (e: any) {
      Alert.alert('PDF Export Error', e?.message || 'Unable to generate branded PDF report.');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExportCSV = async () => {
    try {
      await exportRecordsToCSVNative(filteredBP);
    } catch (e: any) {
      Alert.alert('CSV Error', e.message || 'Unable to export CSV.');
    }
  };

  return (
    <Modal visible={true} transparent={true} animationType="slide">
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          {/* Header */}
          <View style={styles.modalHeader}>
            <View style={styles.headerLeft}>
              <View style={styles.iconCircle}>
                <Ionicons name="document-text" size={20} color="#0284c7" />
              </View>
              <View>
                <Text style={styles.headerTitle}>Physician Clinical Report</Text>
                <Text style={styles.headerSub}>Cardiovascular assessment & summary</Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#64748b" />
            </TouchableOpacity>
          </View>

          {/* Time range selector */}
          <View style={styles.rangeRow}>
            {(['7d', '30d', '90d', 'all'] as const).map((r) => (
              <TouchableOpacity
                key={r}
                style={[styles.rangeBtn, range === r && styles.rangeBtnActive]}
                onPress={() => setRange(r)}
              >
                <Text style={[styles.rangeBtnText, range === r && styles.rangeBtnTextActive]}>
                  {r === 'all' ? 'All Data' : `Last ${r.toUpperCase()}`}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
            {/* Patient Header Box */}
            <View style={styles.patientBox}>
              <View style={styles.patientRow}>
                <View>
                  <Text style={styles.patientName}>{userProfile.name}</Text>
                  <Text style={styles.patientMeta}>
                    {userProfile.age} yrs · {userProfile.gender.toUpperCase()} · BMI: {currentBmi}
                  </Text>
                </View>
                <View style={styles.reportBadge}>
                  <Text style={styles.reportBadgeText}>{count} READINGS</Text>
                </View>
              </View>
            </View>

            {/* Core Averages Matrix */}
            <View style={styles.matrixContainer}>
              <View style={styles.matrixCard}>
                <Text style={styles.matrixLabel}>AVG BLOOD PRESSURE</Text>
                <View style={styles.matrixValRow}>
                  <Text style={styles.matrixPrimaryVal}>{avgSys}/{avgDia}</Text>
                  <Text style={styles.matrixUnit}>mmHg</Text>
                </View>
                <Text style={styles.matrixSub}>
                  Range: {minSys}/{minDia} – {maxSys}/{maxDia}
                </Text>
              </View>

              <View style={styles.matrixCard}>
                <Text style={styles.matrixLabel}>AVG RESTING PULSE</Text>
                <View style={styles.matrixValRow}>
                  <Text style={[styles.matrixPrimaryVal, { color: '#e11d48' }]}>{avgPulse}</Text>
                  <Text style={styles.matrixUnit}>BPM</Text>
                </View>
                <Text style={styles.matrixSub}>Clinical Target: 60-100</Text>
              </View>
            </View>

            {/* Advanced Hemodynamic Parameters */}
            <View style={styles.hemoRow}>
              <View style={styles.hemoItem}>
                <Text style={styles.hemoTitle}>Mean Arterial (MAP)</Text>
                <Text style={styles.hemoVal}>{meanArterialPressure} mmHg</Text>
                <Text style={styles.hemoNormal}>Norm: 70–105 mmHg</Text>
              </View>
              <View style={styles.hemoItem}>
                <Text style={styles.hemoTitle}>Pulse Pressure (PP)</Text>
                <Text style={styles.hemoVal}>{pulsePressure} mmHg</Text>
                <Text style={styles.hemoNormal}>Norm: 30–50 mmHg</Text>
              </View>
            </View>

            {/* Stage Distribution Breakdown */}
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>AHA/ACC 2017 Stage Distribution</Text>
              <View style={styles.stageGrid}>
                {Object.entries(BP_STAGES).map(([key, info]) => {
                  const stageKey = key as BPStage;
                  const stCount = stageCounts[stageKey] || 0;
                  const pct = count ? Math.round((stCount / count) * 100) : 0;
                  return (
                    <View key={key} style={styles.stageRow}>
                      <View style={styles.stageLeft}>
                        <View style={[styles.stageDot, { backgroundColor: info.color }]} />
                        <Text style={styles.stageLabel}>{info.label}</Text>
                      </View>
                      <View style={styles.stageRight}>
                        <Text style={styles.stageCountText}>{stCount} ({pct}%)</Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>

            {/* Glycemic & Lipid Snapshot */}
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Associated Cardiometabolic Panels</Text>
              <View style={styles.panelGrid}>
                <View style={styles.panelBox}>
                  <Text style={styles.panelLabel}>Blood Glucose</Text>
                  <Text style={styles.panelVal}>
                    {bsRecords[0] ? `${bsRecords[0].value} mg/dL` : 'No logs'}
                  </Text>
                  <Text style={styles.panelSub}>{bsRecords[0]?.timing.replace('_', ' ') || 'Fasting'}</Text>
                </View>
                <View style={styles.panelBox}>
                  <Text style={styles.panelLabel}>Total Cholesterol</Text>
                  <Text style={styles.panelVal}>
                    {cholesterolRecords[0] ? `${cholesterolRecords[0].tc} mg/dL` : 'No logs'}
                  </Text>
                  <Text style={styles.panelSub}>
                    LDL: {cholesterolRecords[0]?.ldl || '--'} | HDL: {cholesterolRecords[0]?.hdl || '--'}
                  </Text>
                </View>
              </View>
            </View>

            {/* Doctor Note Section */}
            <View style={styles.doctorBox}>
              <View style={styles.doctorHeader}>
                <Ionicons name="medical" size={16} color="#0f172a" />
                <Text style={styles.doctorTitle}>Physician Review & Clinical Orders</Text>
              </View>
              <View style={styles.signLines}>
                <Text style={styles.signText}>Doctor Signature: _______________________ Date: _________</Text>
                <Text style={styles.signText}>Clinical Impression: [  ] Controlled  [  ] Refractory  [  ] Titration</Text>
              </View>
            </View>
          </ScrollView>

          {/* Footer Actions */}
          <View style={styles.footer}>
            <TouchableOpacity style={styles.csvBtn} onPress={handleExportCSV} activeOpacity={0.7}>
              <Ionicons name="stats-chart" size={16} color="#0f172a" />
              <Text style={styles.csvBtnText}>Export CSV</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.shareBtn}
              onPress={handleSharePdfReport}
              disabled={exportingPdf}
              activeOpacity={0.8}
            >
              <Ionicons name="document-text" size={18} color="#ffffff" />
              <Text style={styles.shareBtnText}>
                {exportingPdf ? 'Generating PDF...' : 'Export Branded PDF'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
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
    fontSize: 17,
    fontWeight: '700',
    color: '#0f172a',
  },
  headerSub: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
  },
  rangeRow: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingVertical: 10,
    gap: 8,
    backgroundColor: '#f8fafc',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  rangeBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
  },
  rangeBtnActive: {
    backgroundColor: '#0284c7',
    borderColor: '#0284c7',
  },
  rangeBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
  },
  rangeBtnTextActive: {
    color: '#ffffff',
  },
  body: {
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  patientBox: {
    backgroundColor: '#f0f9ff',
    borderWidth: 1,
    borderColor: '#bae6fd',
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
  },
  patientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  patientName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0369a1',
  },
  patientMeta: {
    fontSize: 12,
    color: '#0284c7',
    marginTop: 2,
  },
  reportBadge: {
    backgroundColor: '#0284c7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  reportBadgeText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  matrixContainer: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 14,
  },
  matrixCard: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  matrixLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
    textTransform: 'uppercase',
  },
  matrixValRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: 6,
    marginBottom: 4,
    gap: 4,
  },
  matrixPrimaryVal: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0f172a',
  },
  matrixUnit: {
    fontSize: 12,
    color: '#94a3b8',
    fontWeight: '600',
  },
  matrixSub: {
    fontSize: 11,
    color: '#64748b',
  },
  hemoRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 14,
  },
  hemoItem: {
    flex: 1,
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  hemoTitle: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '600',
  },
  hemoVal: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
    marginTop: 4,
  },
  hemoNormal: {
    fontSize: 11,
    color: '#16a34a',
    marginTop: 2,
  },
  sectionCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 10,
  },
  stageGrid: {
    gap: 8,
  },
  stageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  stageLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stageDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  stageLabel: {
    fontSize: 13,
    color: '#334155',
    fontWeight: '500',
  },
  stageRight: {},
  stageCountText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
  },
  panelGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  panelBox: {
    flex: 1,
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    padding: 10,
  },
  panelLabel: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
  },
  panelVal: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
    marginTop: 4,
  },
  panelSub: {
    fontSize: 11,
    color: '#94a3b8',
    marginTop: 2,
  },
  doctorBox: {
    backgroundColor: '#fafafa',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginBottom: 20,
  },
  doctorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  doctorTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  signLines: {
    gap: 8,
    marginTop: 4,
  },
  signText: {
    fontSize: 11,
    color: '#64748b',
  },
  footer: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    gap: 12,
  },
  csvBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f1f5f9',
    paddingVertical: 12,
    borderRadius: 10,
    gap: 6,
  },
  csvBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0f172a',
  },
  shareBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0284c7',
    paddingVertical: 12,
    borderRadius: 10,
    gap: 6,
  },
  shareBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
});
