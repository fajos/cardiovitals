import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { LegalDocumentModal } from './LegalDocumentModal';

interface AuthScreenProps {
  isModal?: boolean;
  onClose?: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ isModal = false, onClose }) => {
  const { colors, isDark } = useTheme();
  const { signIn, signUp, resetPassword, continueAsGuest, authError, clearError, isConfigured } =
    useAuth();

  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [legalDoc, setLegalDoc] = useState<'privacy' | 'terms' | null>(null);

  const switchMode = (next: 'login' | 'signup' | 'reset') => {
    clearError();
    setInfoMessage(null);
    setMode(next);
  };

  const handleSubmit = async () => {
    clearError();
    setInfoMessage(null);

    if (!email.trim()) return;

    setSubmitting(true);
    try {
      if (mode === 'login') {
        const ok = await signIn(email, password);
        if (ok && onClose) onClose();
      } else if (mode === 'signup') {
        const ok = await signUp(email, password, name);
        if (ok && onClose) onClose();
      } else {
        const ok = await resetPassword(email);
        if (ok) {
          setInfoMessage('Password reset email sent! Check your inbox and spam folder.');
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGuest = async () => {
    clearError();
    await continueAsGuest();
    if (onClose) onClose();
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.bg }]} edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {isModal && onClose && (
            <TouchableOpacity style={[styles.modalCloseBtn, { backgroundColor: colors.card, borderColor: colors.border }]} onPress={onClose} activeOpacity={0.7}>
              <Ionicons name="close" size={22} color={colors.textMuted} />
            </TouchableOpacity>
          )}

          {/* Brand Hero */}
          <View style={styles.brandSection}>
            <View style={styles.logoBadge}>
              <Ionicons name="heart" size={30} color="#ffffff" />
            </View>
            <View style={styles.brandRow}>
              <Text style={[styles.brandTitle, { color: colors.text }]}>CardioVitals</Text>
              <View style={[styles.proPill, { backgroundColor: colors.accentSoft }]}>
                <Text style={[styles.proText, { color: colors.accent }]}>PRO</Text>
              </View>
            </View>
            <Text style={[styles.brandSub, { color: colors.textMuted }]}>
              {mode === 'login'
                ? 'Sign in to sync your vitals securely across devices'
                : mode === 'signup'
                ? 'Create your private encrypted cloud health journal'
                : 'Reset your CardioVitals account password'}
            </Text>
          </View>

          {/* Firebase Setup Notice (if .env not filled yet) */}
          {!isConfigured && (
            <View style={[styles.setupBanner, { backgroundColor: isDark ? '#451a03' : '#fffbeb', borderColor: isDark ? '#78350f' : '#fde68a' }]}>
              <Ionicons name="cloud-offline-outline" size={18} color="#f59e0b" />
              <Text style={[styles.setupBannerText, { color: isDark ? '#fde68a' : '#92400e' }]}>
                Firebase keys not yet added to <Text style={styles.mono}>.env</Text>. You can continue offline as a guest now and add Firebase credentials anytime to activate cloud sync.
              </Text>
            </View>
          )}

          {/* Mode Tabs (Sign In / Create Account) */}
          {mode !== 'reset' && (
            <View style={[styles.tabSwitch, { backgroundColor: colors.pillBg }]}>
              <TouchableOpacity
                style={[styles.tabBtn, mode === 'login' && [styles.tabBtnActive, { backgroundColor: colors.pillActiveBg }]]}
                onPress={() => switchMode('login')}
              >
                <Text style={[styles.tabBtnText, { color: colors.textMuted }, mode === 'login' && { color: colors.text }]}>
                  Sign In
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.tabBtn, mode === 'signup' && [styles.tabBtnActive, { backgroundColor: colors.pillActiveBg }]]}
                onPress={() => switchMode('signup')}
              >
                <Text style={[styles.tabBtnText, { color: colors.textMuted }, mode === 'signup' && { color: colors.text }]}>
                  Create Account
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Form Card */}
          <View style={[styles.formCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {authError && (
              <View style={[styles.errorBox, { backgroundColor: isDark ? '#450a0a' : '#fef2f2', borderColor: isDark ? '#7f1d1d' : '#fecaca' }]}>
                <Ionicons name="alert-circle" size={16} color="#ef4444" />
                <Text style={[styles.errorText, { color: isDark ? '#fca5a5' : '#b91c1c' }]}>{authError}</Text>
              </View>
            )}

            {infoMessage && (
              <View style={[styles.infoBox, { backgroundColor: isDark ? '#052e16' : '#f0fdf4', borderColor: isDark ? '#166534' : '#bbf7d0' }]}>
                <Ionicons name="checkmark-circle" size={16} color="#16a34a" />
                <Text style={[styles.infoText, { color: isDark ? '#86efac' : '#15803d' }]}>{infoMessage}</Text>
              </View>
            )}

            {mode === 'signup' && (
              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>Full Name</Text>
                <View style={[styles.inputRow, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder }]}>
                  <Ionicons name="person-outline" size={18} color={colors.textFaint} />
                  <TextInput
                    style={[styles.input, { color: colors.text }]}
                    placeholder="Enter your full name"
                    placeholderTextColor={colors.textFaint}
                    value={name}
                    onChangeText={setName}
                    autoCapitalize="words"
                  />
                </View>
              </View>
            )}

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Email Address</Text>
              <View style={[styles.inputRow, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder }]}>
                <Ionicons name="mail-outline" size={18} color={colors.textFaint} />
                <TextInput
                  style={[styles.input, { color: colors.text }]}
                  placeholder="you@example.com"
                  placeholderTextColor={colors.textFaint}
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>
            </View>

            {mode !== 'reset' && (
              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>Password</Text>
                <View style={[styles.inputRow, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder }]}>
                  <Ionicons name="lock-closed-outline" size={18} color={colors.textFaint} />
                  <TextInput
                    style={[styles.input, { color: colors.text }]}
                    placeholder="At least 6 characters"
                    placeholderTextColor={colors.textFaint}
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                  />
                  <TouchableOpacity onPress={() => setShowPassword((v) => !v)}>
                    <Ionicons
                      name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={18}
                      color={colors.textFaint}
                    />
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {mode === 'login' && (
              <TouchableOpacity
                style={styles.forgotBtn}
                onPress={() => switchMode('reset')}
              >
                <Text style={styles.forgotText}>Forgot password?</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[styles.primaryBtn, submitting && styles.btnDisabled]}
              onPress={handleSubmit}
              disabled={submitting}
              activeOpacity={0.85}
            >
              {submitting ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <Text style={styles.primaryBtnText}>
                  {mode === 'login'
                    ? 'Sign In & Sync Cloud'
                    : mode === 'signup'
                    ? 'Create Free Account'
                    : 'Send Reset Link'}
                </Text>
              )}
            </TouchableOpacity>

            {mode === 'reset' && (
              <TouchableOpacity
                style={styles.backToLoginBtn}
                onPress={() => switchMode('login')}
              >
                <Text style={[styles.backToLoginText, { color: colors.textMuted }]}>Back to Sign In</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Divider */}
          <View style={styles.dividerRow}>
            <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
            <Text style={[styles.dividerText, { color: colors.textFaint }]}>OR</Text>
            <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
          </View>

          {/* Offline Guest Mode Option */}
          <TouchableOpacity
            style={[styles.guestBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
            onPress={handleGuest}
            activeOpacity={0.8}
          >
            <Ionicons name="phone-portrait-outline" size={18} color={colors.textSecondary} />
            <Text style={[styles.guestBtnText, { color: colors.text }]}>
              {isModal ? 'Keep Using Offline Mode' : 'Continue Offline as Guest'}
            </Text>
          </TouchableOpacity>

          <Text style={[styles.privacyFoot, { color: colors.textFaint }]}>
            Guest mode stays 100% offline on this device — no cloud account or database entry is created, and cloud sync is disabled until you sign in.
          </Text>

          <View style={styles.legalLinksRow}>
            <TouchableOpacity onPress={() => setLegalDoc('terms')}>
              <Text style={[styles.legalLinkText, { color: colors.textMuted }]}>Terms of Use</Text>
            </TouchableOpacity>
            <Text style={[styles.legalSep, { color: colors.textFaint }]}>·</Text>
            <TouchableOpacity onPress={() => setLegalDoc('privacy')}>
              <Text style={[styles.legalLinkText, { color: colors.textMuted }]}>Privacy Policy</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <LegalDocumentModal type={legalDoc} onClose={() => setLegalDoc(null)} />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
    maxWidth: 440,
    width: '100%',
    alignSelf: 'center',
  },
  modalCloseBtn: {
    alignSelf: 'flex-end',
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  brandSection: {
    alignItems: 'center',
    marginBottom: 20,
  },
  logoBadge: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: '#e11d48',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    shadowColor: '#e11d48',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 5,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  brandTitle: {
    fontSize: 24,
    fontWeight: '900',
    color: '#0f172a',
    letterSpacing: -0.5,
  },
  proPill: {
    backgroundColor: '#ffe4e6',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  proText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#e11d48',
  },
  brandSub: {
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 19,
  },
  setupBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fcd34d',
    borderRadius: 12,
    padding: 12,
    gap: 8,
    marginBottom: 14,
  },
  setupBannerText: {
    flex: 1,
    fontSize: 11.5,
    color: '#92400e',
    lineHeight: 16,
  },
  mono: {
    fontWeight: '800',
  },
  tabSwitch: {
    flexDirection: 'row',
    backgroundColor: '#e2e8f0',
    borderRadius: 12,
    padding: 3,
    marginBottom: 14,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
  },
  tabBtnActive: {
    backgroundColor: '#ffffff',
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 3,
    elevation: 2,
  },
  tabBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748b',
  },
  tabBtnTextActive: {
    color: '#0f172a',
  },
  formCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
    elevation: 2,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 10,
    padding: 10,
    gap: 8,
    marginBottom: 12,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    color: '#b91c1c',
    lineHeight: 17,
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 10,
    padding: 10,
    gap: 8,
    marginBottom: 12,
  },
  infoText: {
    flex: 1,
    fontSize: 12,
    color: '#15803d',
    lineHeight: 17,
  },
  fieldGroup: {
    marginBottom: 14,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 46,
    gap: 8,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: '#0f172a',
  },
  forgotBtn: {
    alignSelf: 'flex-end',
    marginBottom: 14,
  },
  forgotText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#e11d48',
  },
  primaryBtn: {
    backgroundColor: '#e11d48',
    height: 48,
    borderRadius: 12,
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
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  backToLoginBtn: {
    marginTop: 12,
    alignItems: 'center',
  },
  backToLoginText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748b',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 16,
    gap: 10,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#e2e8f0',
  },
  dividerText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#94a3b8',
  },
  guestBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    height: 46,
    borderRadius: 12,
    gap: 8,
  },
  guestBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  privacyFoot: {
    fontSize: 11,
    color: '#94a3b8',
    textAlign: 'center',
    marginTop: 14,
    lineHeight: 16,
  },
  legalLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
  },
  legalLinkText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#475569',
    textDecorationLine: 'underline',
  },
  legalSep: {
    color: '#94a3b8',
  },
});
