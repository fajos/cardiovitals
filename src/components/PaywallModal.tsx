import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useSubscription, SubscriptionPackage } from '../context/SubscriptionContext';
import { useTheme } from '../context/ThemeContext';
import { LegalDocumentModal } from './LegalDocumentModal';

const PRO_BENEFITS = [
  {
    icon: 'document-text',
    color: '#0284c7',
    bg: '#e0f2fe',
    title: 'Doctor-Ready Branded PDF Reports',
    desc: 'Export printable 30/90-day clinical PDF summaries with embedded charts & MAP.',
  },
  {
    icon: 'medkit',
    color: '#e11d48',
    bg: '#ffe4e6',
    title: 'Medication & BP Correlation Analytics',
    desc: 'Track daily pills and see exact mmHg blood pressure drops after taking meds.',
  },
  {
    icon: 'people',
    color: '#059669',
    bg: '#dcfce7',
    title: 'Caregiver & Family Live Sharing',
    desc: 'Share a secure 6-character code so loved ones can monitor your vitals remotely.',
  },
  {
    icon: 'bluetooth',
    color: '#4f46e5',
    bg: '#eef2ff',
    title: 'Bluetooth Cuff & HR Monitor Sync',
    desc: 'Auto-import readings from Omron, Beurer, Withings & standard BLE cuffs.',
  },
  {
    icon: 'barcode',
    color: '#059669',
    bg: '#ecfdf5',
    title: 'Live Food & Sodium Barcode Scanner',
    desc: 'Scan packaged foods for hidden sodium, Nutri-Score & DASH heart safety.',
  },
  {
    icon: 'trending-up',
    color: '#d97706',
    bg: '#fef3c7',
    title: '30D, 90D & All-Time Trends + Health Score',
    desc: 'Full long-term hemodynamic trends and cardiovascular control grading.',
  },
];

export const PaywallModal: React.FC = () => {
  const { colors, isDark } = useTheme();
  const {
    paywallVisible,
    paywallFeature,
    closePaywall,
    packages,
    purchasePackage,
    restorePurchases,
    loading,
    isConfigured,
    isPro,
    devTogglePro,
  } = useSubscription();

  const [selectedId, setSelectedId] = useState<string>(packages[0]?.identifier || '$rc_annual');
  const [legalDoc, setLegalDoc] = useState<'privacy' | 'terms' | null>(null);

  if (!paywallVisible) return null;

  const selectedPkg: SubscriptionPackage =
    packages.find((p) => p.identifier === selectedId) || packages[0];

  return (
    <Modal visible={paywallVisible} animationType="slide" onRequestClose={closePaywall}>
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.bg }]} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.topBar}>
          <View style={[styles.proTag, { backgroundColor: colors.accentSoft }]}>
            <Ionicons name="sparkles" size={14} color={colors.accent} />
            <Text style={[styles.proTagText, { color: colors.accent }]}>CARDIOVITALS PRO</Text>
          </View>
          <TouchableOpacity onPress={closePaywall} style={[styles.closeBtn, { backgroundColor: colors.cardAlt }]} activeOpacity={0.7}>
            <Ionicons name="close" size={22} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <Text style={[styles.heroTitle, { color: colors.text }]}>Take Full Control of Your Heart Health</Text>
          <Text style={[styles.heroSub, { color: colors.textMuted }]}>
            {paywallFeature
              ? `Upgrade to Pro to unlock ${paywallFeature} and the complete clinical suite.`
              : 'Unlock doctor-ready PDF reports, medication correlation, Bluetooth cuff sync, and family sharing.'}
          </Text>

          {/* Benefits List */}
          <View style={[styles.benefitsCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {PRO_BENEFITS.map((b) => (
              <View key={b.title} style={styles.benefitRow}>
                <View style={[styles.benefitIcon, { backgroundColor: isDark ? colors.cardAlt : b.bg }]}>
                  <Ionicons name={b.icon as any} size={18} color={b.color} />
                </View>
                <View style={styles.benefitTextCol}>
                  <Text style={[styles.benefitTitle, { color: colors.text }]}>{b.title}</Text>
                  <Text style={[styles.benefitDesc, { color: colors.textMuted }]}>{b.desc}</Text>
                </View>
              </View>
            ))}
          </View>

          {/* Plan Selection */}
          <View style={styles.plansCol}>
            {packages.map((pkg) => {
              const isSelected = pkg.identifier === selectedPkg.identifier;
              return (
                <TouchableOpacity
                  key={pkg.identifier}
                  style={[
                    styles.planCard,
                    { backgroundColor: colors.card, borderColor: colors.border },
                    isSelected && { borderColor: colors.accent, backgroundColor: colors.accentSoft },
                  ]}
                  onPress={() => setSelectedId(pkg.identifier)}
                  activeOpacity={0.8}
                >
                  <View style={styles.planLeft}>
                    <View style={styles.planTitleRow}>
                      <Text style={[styles.planTitle, { color: colors.text }, isSelected && { color: colors.accent }]}>
                        {pkg.title}
                      </Text>
                      {pkg.badge && (
                        <View style={styles.badge}>
                          <Text style={styles.badgeText}>{pkg.badge}</Text>
                        </View>
                      )}
                    </View>
                    <Text style={[styles.planSub, { color: colors.textMuted }]}>{pkg.subtitle}</Text>
                  </View>
                  <Text style={[styles.planPrice, { color: colors.text }, isSelected && { color: colors.accent }]}>
                    {pkg.priceString}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {!isConfigured && __DEV__ && (
            <View style={[styles.devNotice, { backgroundColor: isDark ? '#451a03' : '#fffbeb', borderColor: isDark ? '#78350f' : '#fde68a' }]}>
              <Text style={[styles.devNoticeText, { color: isDark ? '#fde68a' : '#92400e' }]}>
                DEV: Store billing key not active in this local environment.
              </Text>
              <TouchableOpacity
                style={styles.devToggleBtn}
                onPress={() => {
                  devTogglePro();
                  closePaywall();
                }}
              >
                <Text style={styles.devToggleBtnText}>
                  {isPro ? 'DEV: Switch to Free Mode' : 'DEV: Preview Pro Unlocked'}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>

        {/* Bottom CTA */}
        <View style={[styles.footer, { backgroundColor: colors.card, borderTopColor: colors.border }]}>
          <TouchableOpacity
            style={[styles.ctaBtn, loading && styles.btnDisabled]}
            onPress={() => purchasePackage(selectedPkg)}
            disabled={loading}
            activeOpacity={0.85}
          >
            {loading ? (
              <ActivityIndicator color="#ffffff" size="small" />
            ) : (
              <Text style={styles.ctaText}>
                {selectedPkg.packageType === 'ANNUAL'
                  ? 'Start 7-Day Free Trial'
                  : `Continue · ${selectedPkg.priceString}`}
              </Text>
            )}
          </TouchableOpacity>

          <View style={styles.footerLinks}>
            <TouchableOpacity onPress={restorePurchases} disabled={loading}>
              <Text style={[styles.restoreText, { color: colors.textSecondary }]}>Restore Purchases</Text>
            </TouchableOpacity>
            <Text style={[styles.dotSep, { color: colors.textFaint }]}>·</Text>
            <TouchableOpacity onPress={() => setLegalDoc('terms')}>
              <Text style={[styles.legalLink, { color: colors.textMuted }]}>Terms of Use</Text>
            </TouchableOpacity>
            <Text style={[styles.dotSep, { color: colors.textFaint }]}>·</Text>
            <TouchableOpacity onPress={() => setLegalDoc('privacy')}>
              <Text style={[styles.legalLink, { color: colors.textMuted }]}>Privacy Policy</Text>
            </TouchableOpacity>
          </View>

          <Text style={[styles.autoRenewDisclosure, { color: colors.textFaint }]}>
            {selectedPkg.packageType === 'LIFETIME'
              ? 'No account required. One-time purchase charged to your store account upon confirmation.'
              : 'No account required. Subscriptions auto-renew unless canceled at least 24 hours before the end of the current period. Manage or cancel anytime in your Store Account Settings.'}
          </Text>
        </View>

        <LegalDocumentModal type={legalDoc} onClose={() => setLegalDoc(null)} />
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  proTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffe4e6',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    gap: 5,
  },
  proTagText: {
    fontSize: 11,
    fontWeight: '900',
    color: '#e11d48',
    letterSpacing: 0.5,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  heroTitle: {
    fontSize: 23,
    fontWeight: '900',
    color: '#0f172a',
    letterSpacing: -0.4,
    marginTop: 4,
  },
  heroSub: {
    fontSize: 13,
    color: '#64748b',
    marginTop: 6,
    lineHeight: 19,
    marginBottom: 16,
  },
  benefitsCard: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 12,
    marginBottom: 16,
  },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  benefitIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  benefitTextCol: {
    flex: 1,
    minWidth: 0,
  },
  benefitTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a',
  },
  benefitDesc: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 1,
    lineHeight: 15,
  },
  plansCol: {
    gap: 10,
    marginBottom: 12,
  },
  planCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 2,
    borderColor: '#e2e8f0',
    gap: 10,
  },
  planCardSelected: {
    borderColor: '#e11d48',
    backgroundColor: '#fff1f2',
  },
  planLeft: {
    flex: 1,
    minWidth: 0,
  },
  planTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  planTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  planTitleSelected: {
    color: '#9f1239',
  },
  badge: {
    backgroundColor: '#e11d48',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  badgeText: {
    fontSize: 9,
    fontWeight: '900',
    color: '#ffffff',
  },
  planSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  planPrice: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0f172a',
    flexShrink: 0,
  },
  planPriceSelected: {
    color: '#e11d48',
  },
  devNotice: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fcd34d',
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  devNoticeText: {
    fontSize: 11,
    color: '#92400e',
    lineHeight: 16,
  },
  devToggleBtn: {
    backgroundColor: '#0f172a',
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  devToggleBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 16,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  ctaBtn: {
    backgroundColor: '#e11d48',
    height: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#e11d48',
    shadowOpacity: 0.25,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 6,
    elevation: 3,
  },
  btnDisabled: {
    opacity: 0.7,
  },
  ctaText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  footerLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    gap: 6,
  },
  restoreText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0284c7',
  },
  legalLink: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#475569',
    textDecorationLine: 'underline',
  },
  dotSep: {
    color: '#94a3b8',
  },
  autoRenewDisclosure: {
    fontSize: 10,
    color: '#94a3b8',
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 14,
  },
});
