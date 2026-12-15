import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

interface HeaderProps {
  onOpenAddModal: () => void;
  onOpenPPG: () => void;
  onOpenScanner: () => void;
  onOpenReport: () => void;
  onOpenBluetooth: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onOpenAddModal,
  onOpenPPG,
  onOpenScanner,
  onOpenReport,
  onOpenBluetooth,
}) => {
  const { colors, isDark } = useTheme();
  return (
    <View
      style={[
        styles.headerContainer,
        { backgroundColor: colors.headerBg, borderBottomColor: colors.border },
      ]}
    >
      <View style={styles.brandRow}>
        <View style={styles.logoBadge}>
          <Ionicons name="heart" size={17} color="#ffffff" />
        </View>
        <View style={styles.titleColumn}>
          <View style={styles.brandTitleRow}>
            <Text
              style={[styles.brandName, { color: colors.text }]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              CardioVitals
            </Text>
            <View style={[styles.proPill, { backgroundColor: colors.accentSoft }]}>
              <Text style={[styles.proText, { color: colors.accent }]}>PRO</Text>
            </View>
          </View>
          <Text
            style={[styles.subTitle, { color: colors.textMuted }]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            Vitals Suite
          </Text>
        </View>
      </View>

      <View style={styles.actionsRow}>
        <TouchableOpacity
          style={[
            styles.iconButton,
            { backgroundColor: colors.cardAlt, borderColor: colors.border },
          ]}
          onPress={onOpenBluetooth}
          activeOpacity={0.7}
        >
          <Ionicons name="bluetooth" size={16} color={isDark ? '#38bdf8' : '#0284c7'} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.iconButton,
            { backgroundColor: colors.cardAlt, borderColor: colors.border },
          ]}
          onPress={onOpenReport}
          activeOpacity={0.7}
        >
          <Ionicons name="document-text-outline" size={16} color={colors.textSecondary} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.iconButton,
            { backgroundColor: colors.cardAlt, borderColor: colors.border },
          ]}
          onPress={onOpenScanner}
          activeOpacity={0.7}
        >
          <Ionicons name="qr-code-outline" size={16} color={colors.textSecondary} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.iconButton,
            { backgroundColor: colors.accentSoft, borderColor: colors.accentBorder },
          ]}
          onPress={onOpenPPG}
          activeOpacity={0.7}
        >
          <Ionicons name="pulse" size={16} color={colors.accent} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.addButton} onPress={onOpenAddModal} activeOpacity={0.8}>
          <Ionicons name="add" size={16} color="#ffffff" />
          <Text style={styles.addButtonText}>Log</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  headerContainer: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  logoBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#e11d48',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
    flexShrink: 0,
    shadowColor: '#e11d48',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  titleColumn: {
    justifyContent: 'center',
    flexShrink: 1,
    minWidth: 0,
  },
  brandTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  brandName: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: -0.3,
    flexShrink: 1,
  },
  proPill: {
    backgroundColor: '#ffe4e6',
    paddingHorizontal: 4,
    paddingVertical: 1.5,
    borderRadius: 5,
    marginLeft: 4,
    flexShrink: 0,
  },
  proText: {
    fontSize: 8,
    fontWeight: '900',
    color: '#e11d48',
  },
  subTitle: {
    fontSize: 9.5,
    fontWeight: '600',
    color: '#64748b',
    marginTop: 1,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 0,
  },
  iconButton: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ppgButton: {
    backgroundColor: '#fff1f2',
    borderColor: '#fecdd3',
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#e11d48',
    paddingHorizontal: 9,
    height: 32,
    borderRadius: 9,
    gap: 2,
    shadowColor: '#e11d48',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  addButtonText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
});
