import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import {
  LEGAL_URLS,
  PRIVACY_POLICY_SECTIONS,
  TERMS_OF_USE_SECTIONS,
} from '../constants/legal';

interface LegalDocumentModalProps {
  type: 'privacy' | 'terms' | null;
  onClose: () => void;
}

export const LegalDocumentModal: React.FC<LegalDocumentModalProps> = ({ type, onClose }) => {
  const { colors, isDark } = useTheme();
  if (!type) return null;

  const isPrivacy = type === 'privacy';
  const title = isPrivacy ? 'Privacy Policy' : 'Terms of Use (EULA)';
  const sections = isPrivacy ? PRIVACY_POLICY_SECTIONS : TERMS_OF_USE_SECTIONS;
  const externalUrl = isPrivacy ? LEGAL_URLS.privacyPolicy : LEGAL_URLS.termsOfUse;

  const handleOpenExternal = () => {
    if (externalUrl) {
      Linking.openURL(externalUrl).catch(() => {});
    }
  };

  return (
    <Modal visible={true} transparent={true} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: colors.overlay }]}>
        <View style={[styles.sheet, { backgroundColor: colors.card }]}>
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <View style={styles.headerLeft}>
              <Ionicons
                name={isPrivacy ? 'shield-checkmark' : 'document-text'}
                size={20}
                color="#38bdf8"
              />
              <View>
                <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
                <Text style={[styles.effective, { color: colors.textMuted }]}>Effective: {LEGAL_URLS.effectiveDate}</Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={[styles.closeBtn, { backgroundColor: colors.cardAlt }]} activeOpacity={0.7}>
              <Ionicons name="close" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            showsVerticalScrollIndicator={false}
          >
            {sections.map((sec) => (
              <View key={sec.heading} style={[styles.sectionBlock, { borderBottomColor: colors.borderSubtle }]}>
                <Text style={[styles.sectionHeading, { color: colors.text }]}>{sec.heading}</Text>
                <Text style={[styles.sectionBody, { color: colors.textSecondary }]}>{sec.body}</Text>
              </View>
            ))}

            {externalUrl ? (
              <TouchableOpacity
                style={[
                  styles.webLinkBtn,
                  { backgroundColor: isDark ? '#0c4a6e' : '#f0f9ff', borderColor: isDark ? '#0369a1' : '#bae6fd' },
                ]}
                onPress={handleOpenExternal}
                activeOpacity={0.75}
              >
                <Ionicons name="open-outline" size={16} color={isDark ? '#7dd3fc' : '#0284c7'} />
                <Text style={[styles.webLinkText, { color: isDark ? '#7dd3fc' : '#0284c7' }]}>Open Full Web Version</Text>
              </TouchableOpacity>
            ) : null}

            <Text style={[styles.footerText, { color: colors.textFaint }]}>
              CardioVitals Pro · {LEGAL_URLS.developerName} · {LEGAL_URLS.supportEmail}
            </Text>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '88%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  effective: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 1,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    paddingHorizontal: 20,
  },
  bodyContent: {
    paddingVertical: 16,
    paddingBottom: 36,
    gap: 14,
  },
  sectionBlock: {
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  sectionHeading: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 4,
  },
  sectionBody: {
    fontSize: 12.5,
    color: '#475569',
    lineHeight: 19,
  },
  webLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f0f9ff',
    borderWidth: 1,
    borderColor: '#bae6fd',
    paddingVertical: 10,
    borderRadius: 10,
    gap: 6,
  },
  webLinkText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0284c7',
  },
  footerText: {
    fontSize: 11,
    color: '#94a3b8',
    textAlign: 'center',
    marginTop: 4,
  },
});
