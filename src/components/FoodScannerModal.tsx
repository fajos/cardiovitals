import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions, BarcodeScanningResult } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { FoodItem } from '../types';
import { SAMPLE_FOOD_DATABASE } from '../utils/seedData';
import { lookupFoodByBarcode, searchFoodsOnline } from '../utils/openFoodFacts';
import { useTheme } from '../context/ThemeContext';

interface FoodScannerModalProps {
  onClose: () => void;
}

export const FoodScannerModal: React.FC<FoodScannerModalProps> = ({ onClose }) => {
  const { colors, isDark } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();

  const [mode, setMode] = useState<'scan' | 'search'>(Platform.OS === 'web' ? 'search' : 'scan');
  const [torchOn, setTorchOn] = useState(false);
  const [scanningActive, setScanningActive] = useState(true);
  const [loading, setLoading] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<FoodItem[]>(SAMPLE_FOOD_DATABASE);
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(null);

  const lastScannedRef = useRef<string>('');

  const handleBarcodeScanned = async (result: BarcodeScanningResult) => {
    const code = result?.data?.trim();
    if (!code || !scanningActive || loading || code === lastScannedRef.current) return;

    lastScannedRef.current = code;
    setScanningActive(false);
    setStatusError(null);
    setLoading(true);

    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch {
      // ignore
    }

    try {
      const food = await lookupFoodByBarcode(code);
      if (food) {
        setSelectedFood(food);
      } else {
        setStatusError(
          `Barcode ${code} was not found in Open Food Facts. Try searching by product name.`
        );
      }
    } catch {
      setStatusError('Network error while looking up barcode. Check your internet connection.');
    } finally {
      setLoading(false);
    }
  };

  const handleScanAgain = () => {
    lastScannedRef.current = '';
    setSelectedFood(null);
    setStatusError(null);
    setScanningActive(true);
    setMode('scan');
  };

  const handleSearchSubmit = async () => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults(SAMPLE_FOOD_DATABASE);
      return;
    }

    setLoading(true);
    setStatusError(null);
    try {
      const results = await searchFoodsOnline(q);
      setSearchResults(results);
      if (results.length === 0) {
        setStatusError(`No packaged foods found matching "${q}".`);
      } else if (results.length === 1) {
        setSelectedFood(results[0]);
      }
    } catch {
      const fallback = SAMPLE_FOOD_DATABASE.filter(
        (f) =>
          f.name.toLowerCase().includes(q.toLowerCase()) ||
          f.brand.toLowerCase().includes(q.toLowerCase()) ||
          f.barcode.includes(q)
      );
      setSearchResults(fallback);
      setStatusError('Offline — showing local sample matches only.');
    } finally {
      setLoading(false);
    }
  };

  const getScoreColor = (grade: FoodItem['nutriScore']) => {
    switch (grade) {
      case 'A':
        return '#059669';
      case 'B':
        return '#10b981';
      case 'C':
        return '#f59e0b';
      case 'D':
        return '#f97316';
      default:
        return '#dc2626';
    }
  };

  const getSodiumVerdict = (sodiumMg: number) => {
    if (sodiumMg <= 140) {
      return {
        bg: '#ecfdf5',
        border: '#a7f3d0',
        color: '#047857',
        icon: 'checkmark-circle' as const,
        title: 'Heart-Healthy · Low Sodium',
        desc: `At ${sodiumMg} mg per 100g, this fits comfortably within the AHA/DASH low-sodium target.`,
      };
    }
    if (sodiumMg <= 400) {
      return {
        bg: '#fefce8',
        border: '#fde68a',
        color: '#a16207',
        icon: 'alert-circle' as const,
        title: 'Moderate Sodium · Watch Portion',
        desc: `Contains ${sodiumMg} mg sodium per 100g. Enjoy in moderation and balance with potassium-rich foods.`,
      };
    }
    return {
      bg: '#fef2f2',
      border: '#fecaca',
      color: '#b91c1c',
      icon: 'warning' as const,
      title: 'High Sodium Warning (Hypertension Risk)',
      desc: `Contains ${sodiumMg} mg sodium per 100g. High sodium promotes fluid retention and elevated blood pressure.`,
    };
  };

  return (
    <Modal visible={true} transparent={true} animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
          {/* Header */}
          <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
            <View style={styles.headerLeft}>
              <View style={[styles.iconCircle, { backgroundColor: isDark ? '#052e16' : '#ecfdf5' }]}>
                <Ionicons name="barcode" size={18} color="#10b981" />
              </View>
              <View>
                <Text style={[styles.headerTitle, { color: colors.text }]}>Food & Nutrition Scanner</Text>
                <Text style={[styles.headerSub, { color: colors.textMuted }]}>Live barcode scan · Sodium & DASH safety</Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={[styles.closeBtn, { backgroundColor: colors.cardAlt }]} activeOpacity={0.7}>
              <Ionicons name="close" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          {/* Mode Tabs */}
          <View style={[styles.modeRow, { backgroundColor: colors.cardAlt, borderBottomColor: colors.border }]}>
            <TouchableOpacity
              style={[
                styles.modeBtn,
                { backgroundColor: colors.card, borderColor: colors.border },
                mode === 'scan' && { backgroundColor: isDark ? '#052e16' : '#ecfdf5', borderColor: isDark ? '#166534' : '#a7f3d0' },
              ]}
              onPress={() => {
                setMode('scan');
                setSelectedFood(null);
                setStatusError(null);
                lastScannedRef.current = '';
                setScanningActive(true);
              }}
            >
              <Ionicons name="camera" size={14} color={mode === 'scan' ? '#10b981' : colors.textMuted} />
              <Text style={[styles.modeText, { color: colors.textMuted }, mode === 'scan' && { color: isDark ? '#6ee7b7' : '#059669' }]}>
                Scan Barcode
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.modeBtn,
                { backgroundColor: colors.card, borderColor: colors.border },
                mode === 'search' && { backgroundColor: isDark ? '#052e16' : '#ecfdf5', borderColor: isDark ? '#166534' : '#a7f3d0' },
              ]}
              onPress={() => {
                setMode('search');
                setScanningActive(false);
              }}
            >
              <Ionicons name="search" size={14} color={mode === 'search' ? '#10b981' : colors.textMuted} />
              <Text style={[styles.modeText, { color: colors.textMuted }, mode === 'search' && { color: isDark ? '#6ee7b7' : '#059669' }]}>
                Search Food / UPC
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* LIVE BARCODE CAMERA SCANNER */}
            {mode === 'scan' && !selectedFood && (
              <View style={styles.scannerSection}>
                {Platform.OS === 'web' ? (
                  <View style={[styles.permBox, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}>
                    <Ionicons name="phone-portrait-outline" size={34} color="#10b981" />
                    <Text style={[styles.permTitle, { color: colors.text }]}>Mobile Camera Required</Text>
                    <Text style={[styles.permDesc, { color: colors.textMuted }]}>
                      Live barcode scanning runs on mobile devices. Use "Search Food / UPC" on web.
                    </Text>
                  </View>
                ) : !permission?.granted ? (
                  <View style={[styles.permBox, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}>
                    <Ionicons name="camera-outline" size={38} color="#10b981" />
                    <Text style={[styles.permTitle, { color: colors.text }]}>Allow Camera for Barcode Scanning</Text>
                    <Text style={[styles.permDesc, { color: colors.textMuted }]}>
                      Point your rear camera at any packaged food barcode (EAN / UPC) to inspect its sodium and heart safety.
                    </Text>
                    <TouchableOpacity
                      style={styles.permBtn}
                      onPress={requestPermission}
                      activeOpacity={0.85}
                    >
                      <Text style={styles.permBtnText}>Enable Camera Scanner</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={styles.cameraBox}>
                    <CameraView
                      style={styles.cameraView}
                      facing="back"
                      enableTorch={torchOn}
                      barcodeScannerSettings={{
                        barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128'],
                      }}
                      onBarcodeScanned={scanningActive ? handleBarcodeScanned : undefined}
                    />
                    {/* Viewfinder Reticle */}
                    <View style={styles.reticleOverlay} pointerEvents="none">
                      <View style={styles.reticleFrame} />
                      <Text style={styles.reticleHint}>
                        {loading ? 'Looking up nutrition facts...' : 'Align barcode inside the box'}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.torchBtn}
                      onPress={() => setTorchOn((t) => !t)}
                      activeOpacity={0.8}
                    >
                      <Ionicons
                        name={torchOn ? 'flash' : 'flash-outline'}
                        size={18}
                        color={torchOn ? '#fde047' : '#ffffff'}
                      />
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}

            {/* SEARCH BAR (Search Mode) */}
            {mode === 'search' && (
              <>
                <View style={styles.searchRow}>
                  <View style={[styles.searchBar, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder }]}>
                    <Ionicons name="search" size={16} color={colors.textFaint} />
                    <TextInput
                      style={[styles.searchInput, { color: colors.text }]}
                      placeholder="Food name or barcode (e.g. Oats, Yogurt, Soup)..."
                      placeholderTextColor={colors.textFaint}
                      value={searchQuery}
                      onChangeText={setSearchQuery}
                      onSubmitEditing={handleSearchSubmit}
                      returnKeyType="search"
                    />
                  </View>
                  <TouchableOpacity
                    style={styles.searchGoBtn}
                    onPress={handleSearchSubmit}
                    disabled={loading}
                  >
                    <Text style={styles.searchGoText}>Search</Text>
                  </TouchableOpacity>
                </View>

                <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
                  {searchQuery.trim() ? 'Search Results (Tap to Inspect):' : 'Quick Reference Foods:'}
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.sampleScroll}
                >
                  {searchResults.map((f) => {
                    const isSel = selectedFood?.id === f.id;
                    return (
                      <TouchableOpacity
                        key={f.id}
                        style={[
                          styles.sampleChip,
                          { backgroundColor: colors.cardAlt, borderColor: colors.border },
                          isSel && { backgroundColor: isDark ? '#052e16' : '#ecfdf5', borderColor: isDark ? '#166534' : '#6ee7b7' },
                        ]}
                        onPress={() => setSelectedFood(f)}
                      >
                        <Ionicons
                          name="barcode-outline"
                          size={14}
                          color={isSel ? '#10b981' : colors.textMuted}
                        />
                        <View style={{ maxWidth: 140 }}>
                          <Text
                            style={[styles.sampleName, { color: colors.text }, isSel && { color: isDark ? '#6ee7b7' : '#047857' }]}
                            numberOfLines={1}
                          >
                            {f.name}
                          </Text>
                          <Text style={[styles.sampleBrand, { color: colors.textMuted }]} numberOfLines={1}>
                            {f.brand} · {f.sodiumMg}mg Na
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </>
            )}

            {/* Loading Indicator */}
            {loading && (
              <View style={styles.loadingRow}>
                <ActivityIndicator size="small" color="#059669" />
                <Text style={styles.loadingText}>Fetching nutrition data from Open Food Facts...</Text>
              </View>
            )}

            {/* Error Banner */}
            {statusError && (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle" size={16} color="#b45309" />
                <Text style={styles.errorText}>{statusError}</Text>
                {mode === 'scan' && (
                  <TouchableOpacity onPress={handleScanAgain}>
                    <Text style={styles.retryLink}>Retry</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            {/* SELECTED PRODUCT NUTRITION & CARDIAC VERDICT */}
            {selectedFood && (
              <View style={[styles.detailCard, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}>
                <View style={styles.detailHeader}>
                  <View style={styles.detailTitleCol}>
                    <Text style={[styles.brandBadge, { color: colors.textMuted }]}>{selectedFood.brand}</Text>
                    <Text style={[styles.foodName, { color: colors.text }]}>{selectedFood.name}</Text>
                    {selectedFood.barcode ? (
                      <Text style={[styles.barcodeText, { color: colors.textFaint }]}>Barcode: {selectedFood.barcode}</Text>
                    ) : null}
                  </View>
                  <View
                    style={[
                      styles.nutriBadge,
                      { backgroundColor: getScoreColor(selectedFood.nutriScore) },
                    ]}
                  >
                    <Text style={styles.nutriLabel}>SCORE</Text>
                    <Text style={styles.nutriGrade}>{selectedFood.nutriScore}</Text>
                  </View>
                </View>

                {/* Cardiac Sodium Verdict */}
                {(() => {
                  const v = getSodiumVerdict(selectedFood.sodiumMg);
                  return (
                    <View
                      style={[
                        styles.verdictBox,
                        { backgroundColor: v.bg, borderColor: v.border },
                      ]}
                    >
                      <Ionicons name={v.icon} size={20} color={v.color} />
                      <View style={styles.verdictTextCol}>
                        <Text style={[styles.verdictTitle, { color: v.color }]}>{v.title}</Text>
                        <Text style={styles.verdictDesc}>{v.desc}</Text>
                      </View>
                    </View>
                  );
                })()}

                {/* Per 100g Nutrition Grid */}
                <Text style={[styles.per100Label, { color: colors.textFaint }]}>NUTRITION FACTS (PER 100g / 100ml)</Text>
                <View style={styles.macroGrid}>
                  <View style={[styles.macroBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <Text style={[styles.macroVal, { color: colors.text }]}>{selectedFood.sodiumMg} mg</Text>
                    <Text style={[styles.macroName, { color: colors.textMuted }]}>Sodium</Text>
                  </View>
                  <View style={[styles.macroBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <Text style={[styles.macroVal, { color: colors.text }]}>{selectedFood.caloriesPer100g}</Text>
                    <Text style={[styles.macroName, { color: colors.textMuted }]}>Calories</Text>
                  </View>
                  <View style={[styles.macroBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <Text style={[styles.macroVal, { color: colors.text }]}>{selectedFood.sugarG} g</Text>
                    <Text style={[styles.macroName, { color: colors.textMuted }]}>Sugar</Text>
                  </View>
                  <View style={[styles.macroBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <Text style={[styles.macroVal, { color: colors.text }]}>{selectedFood.carbsG} g</Text>
                    <Text style={[styles.macroName, { color: colors.textMuted }]}>Carbs</Text>
                  </View>
                  <View style={[styles.macroBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <Text style={[styles.macroVal, { color: colors.text }]}>{selectedFood.fatG} g</Text>
                    <Text style={[styles.macroName, { color: colors.textMuted }]}>Fat</Text>
                  </View>
                  <View style={[styles.macroBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <Text style={[styles.macroVal, { color: colors.text }]}>{selectedFood.proteinG} g</Text>
                    <Text style={[styles.macroName, { color: colors.textMuted }]}>Protein</Text>
                  </View>
                </View>

                {Platform.OS !== 'web' && (
                  <TouchableOpacity
                    style={styles.scanAgainBtn}
                    onPress={handleScanAgain}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="barcode-outline" size={17} color="#ffffff" />
                    <Text style={styles.scanAgainText}>Scan Another Product</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            <Text style={styles.attribution}>
              Nutrition data powered by Open Food Facts (openfoodfacts.org).
            </Text>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '92%',
    paddingBottom: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#ecfdf5',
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
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
    backgroundColor: '#f8fafc',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  modeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 9,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    gap: 6,
  },
  modeBtnActive: {
    borderColor: '#059669',
    backgroundColor: '#ecfdf5',
  },
  modeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748b',
  },
  modeTextActive: {
    color: '#059669',
  },
  bodyScroll: {
    paddingHorizontal: 16,
  },
  bodyContent: {
    paddingVertical: 14,
    paddingBottom: 24,
    gap: 12,
  },
  scannerSection: {
    width: '100%',
  },
  permBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
  },
  permTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
    textAlign: 'center',
  },
  permDesc: {
    fontSize: 12,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 18,
  },
  permBtn: {
    marginTop: 6,
    backgroundColor: '#059669',
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 11,
  },
  permBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  cameraBox: {
    width: '100%',
    height: 250,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#0f172a',
    position: 'relative',
  },
  cameraView: {
    flex: 1,
  },
  reticleOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.2)',
  },
  reticleFrame: {
    width: 220,
    height: 110,
    borderWidth: 2.5,
    borderColor: '#10b981',
    borderRadius: 14,
    backgroundColor: 'rgba(16, 185, 129, 0.06)',
  },
  reticleHint: {
    marginTop: 12,
    fontSize: 11.5,
    fontWeight: '700',
    color: '#ffffff',
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  torchBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchRow: {
    flexDirection: 'row',
    gap: 8,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 11,
    paddingHorizontal: 11,
    height: 44,
    gap: 7,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: '#0f172a',
  },
  searchGoBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 14,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchGoText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '800',
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
  },
  sampleScroll: {
    flexGrow: 0,
  },
  sampleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginRight: 8,
    gap: 7,
  },
  sampleChipActive: {
    backgroundColor: '#ecfdf5',
    borderColor: '#10b981',
  },
  sampleName: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0f172a',
  },
  sampleNameActive: {
    color: '#047857',
  },
  sampleBrand: {
    fontSize: 10,
    color: '#64748b',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
  },
  loadingText: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '600',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fcd34d',
    borderRadius: 10,
    padding: 10,
    gap: 8,
  },
  errorText: {
    flex: 1,
    fontSize: 11.5,
    color: '#92400e',
    lineHeight: 16,
  },
  retryLink: {
    fontSize: 12,
    fontWeight: '800',
    color: '#059669',
  },
  detailCard: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 12,
  },
  detailHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  detailTitleCol: {
    flex: 1,
    minWidth: 0,
  },
  brandBadge: {
    fontSize: 10,
    fontWeight: '800',
    color: '#059669',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  foodName: {
    fontSize: 17,
    fontWeight: '900',
    color: '#0f172a',
    marginTop: 2,
  },
  barcodeText: {
    fontSize: 11,
    color: '#94a3b8',
    marginTop: 2,
  },
  nutriBadge: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  nutriLabel: {
    fontSize: 8,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.85)',
  },
  nutriGrade: {
    fontSize: 20,
    fontWeight: '900',
    color: '#ffffff',
    lineHeight: 22,
  },
  verdictBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 11,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  verdictTextCol: {
    flex: 1,
    minWidth: 0,
  },
  verdictTitle: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  verdictDesc: {
    fontSize: 11.5,
    color: '#475569',
    marginTop: 2,
    lineHeight: 16,
  },
  per100Label: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.5,
  },
  macroGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  macroBox: {
    width: '31%',
    flexGrow: 1,
    backgroundColor: '#f8fafc',
    borderRadius: 11,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#f1f5f9',
  },
  macroVal: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0f172a',
  },
  macroName: {
    fontSize: 10,
    fontWeight: '600',
    color: '#64748b',
    marginTop: 2,
  },
  scanAgainBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#059669',
    paddingVertical: 12,
    borderRadius: 11,
    gap: 6,
  },
  scanAgainText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  attribution: {
    fontSize: 10.5,
    color: '#94a3b8',
    textAlign: 'center',
    marginTop: 4,
  },
});
