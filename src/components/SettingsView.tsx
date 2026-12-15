import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  Modal,
  Platform,
  TextInput,
  ActivityIndicator,
  KeyboardAvoidingView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import * as Updates from 'expo-updates';
import { useHealth } from '../context/HealthContext';
import { useAuth } from '../context/AuthContext';
import { useSubscription } from '../context/SubscriptionContext';
import { useTheme, ThemeMode } from '../context/ThemeContext';
import { ProfileEditModal } from './ProfileEditModal';
import { LegalDocumentModal } from './LegalDocumentModal';

interface SettingsViewProps {
  onOpenAuthModal?: () => void;
  onOpenMedications?: () => void;
  onOpenCaregiver?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  onOpenAuthModal,
  onOpenMedications,
  onOpenCaregiver,
}) => {
  const {
    userProfile,
    medications,
    caregiverShareCode,
    resetToDefaultData,
    loadDemoSeedData,
    exportBackupJson,
    importBackupJson,
    syncStatus,
    lastSyncedAt,
    syncNow,
  } = useHealth();
  const { user, signOut, deleteAccount, isConfigured } = useAuth();
  const { isPro, openPaywall } = useSubscription();
  const { mode: themeMode, isDark, colors, setMode: setThemeMode } = useTheme();

  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileModalSection, setProfileModalSection] = useState<'personal' | 'targets'>('personal');
  const [standardsModalOpen, setStandardsModalOpen] = useState(false);
  const [disclaimerModalOpen, setDisclaimerModalOpen] = useState(false);
  const [legalDoc, setLegalDoc] = useState<'privacy' | 'terms' | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  const initials = (userProfile.name || 'CV')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  const openProfileEditor = (section: 'personal' | 'targets') => {
    setProfileModalSection(section);
    setProfileModalOpen(true);
  };

  const handleProfileSaved = () => {
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2200);
  };

  const handleCheckForUpdates = async () => {
    if (Platform.OS === 'web' || !Updates.isEnabled) {
      Alert.alert(
        'OTA Updates',
        'Over-the-air updates are active on EAS preview and production builds (disabled in local Metro dev mode).'
      );
      return;
    }

    setCheckingUpdate(true);
    try {
      const check = await Updates.checkForUpdateAsync();
      if (check.isAvailable) {
        await Updates.fetchUpdateAsync();
        Alert.alert(
          'Update Ready',
          'A new version of CardioVitals Pro has been downloaded. Restart now to apply it?',
          [
            { text: 'Later', style: 'cancel' },
            { text: 'Restart Now', onPress: () => Updates.reloadAsync() },
          ]
        );
      } else {
        Alert.alert('Up to Date', 'You are running the latest version of CardioVitals Pro.');
      }
    } catch (e: any) {
      Alert.alert('Update Check Failed', e?.message || 'Unable to check for updates right now.');
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleExportBackup = async () => {
    try {
      const json = await exportBackupJson();
      const fileName = `CardioVitals_Backup_${new Date().toISOString().split('T')[0]}.json`;
      const file = new File(Paths.cache, fileName);
      file.create({ overwrite: true });
      await file.write(json);

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file.uri, {
          mimeType: 'application/json',
          dialogTitle: 'Export CardioVitals Pro Backup',
          UTI: 'public.json',
        });
      } else {
        Alert.alert('Backup Generated', `Backup file saved locally:\n${file.uri}`);
      }
    } catch (e: any) {
      Alert.alert('Export Failed', e.message || 'Unable to export backup file.');
    }
  };

  const handleImportBackup = async () => {
    try {
      const picked = await File.pickFileAsync({
        mimeTypes: ['application/json', 'text/plain', '*/*'],
      });
      if (picked.canceled || !picked.result) return;

      const content = await picked.result.text();
      Alert.alert(
        'Restore Backup',
        'Importing this backup will replace your current local health records and profile with the backup file. Continue?',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Restore',
            onPress: async () => {
              const ok = await importBackupJson(content);
              if (ok) {
                Alert.alert('Backup Restored', 'Your health logs, medications, and profile have been restored.');
              } else {
                Alert.alert('Invalid Backup File', 'The selected file is not a valid CardioVitals Pro JSON backup.');
              }
            },
          },
        ]
      );
    } catch (e: any) {
      Alert.alert('Import Failed', e?.message || 'Unable to read the selected backup file.');
    }
  };

  const handleResetData = () => {
    Alert.alert(
      'Reset & Start Afresh',
      'This will clear all logged blood pressure, pulse, sugar, and vitals records on this device. Are you sure?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear All Data',
          style: 'destructive',
          onPress: () => {
            resetToDefaultData();
            Alert.alert('Clean Start', 'All local health logs have been cleared.');
          },
        },
      ]
    );
  };

  const handleSignOut = () => {
    Alert.alert(
      'Sign Out',
      isPro
        ? 'Your synced health data remains safely stored in your cloud account. Local data on this device will be wiped upon sign-out. Continue?'
        : 'All local health data on this device will be wiped when you sign out. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign Out', style: 'destructive', onPress: () => signOut() },
      ]
    );
  };

  const handleConfirmDeleteAccount = async () => {
    setDeleteError(null);
    setDeletingAccount(true);
    try {
      const res = await deleteAccount(deletePassword.trim() || undefined, caregiverShareCode);
      if (res.ok) {
        resetToDefaultData();
        setDeletePassword('');
        setDeleteModalOpen(false);
        Alert.alert(
          'Account Deleted',
          'Your account, cloud health records, and any caregiver share codes have been permanently deleted.'
        );
      } else {
        setDeleteError(res.error || 'Unable to delete account.');
      }
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.contentContainer}
      showsVerticalScrollIndicator={false}
    >
      {savedToast && (
        <View style={[styles.toastBanner, { backgroundColor: isDark ? '#052e16' : '#f0fdf4', borderColor: isDark ? '#166534' : '#bbf7d0' }]}>
          <Ionicons name="checkmark-circle" size={17} color="#16a34a" />
          <Text style={[styles.toastText, { color: isDark ? '#86efac' : '#15803d' }]}>Profile updated</Text>
        </View>
      )}

      {/* Clean Profile Hero Card */}
      <View style={[styles.profileCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.profileTopRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials || 'CV'}</Text>
          </View>
          <View style={styles.profileIdentity}>
            <Text style={[styles.profileName, { color: colors.text }]} numberOfLines={1}>
              {userProfile.name}
            </Text>
            <Text style={[styles.profileEmail, { color: colors.textMuted }]} numberOfLines={1}>
              {user ? user.email : 'Offline Guest Mode · Local Only'}
            </Text>
          </View>
          <TouchableOpacity
            style={[styles.editChip, { backgroundColor: colors.accentSoft, borderColor: colors.accentBorder }]}
            onPress={() => openProfileEditor('personal')}
            activeOpacity={0.75}
          >
            <Ionicons name="create-outline" size={15} color={colors.accent} />
            <Text style={[styles.editChipText, { color: colors.accent }]}>Edit</Text>
          </TouchableOpacity>
        </View>

        <View style={[styles.statsStrip, { backgroundColor: colors.cardAlt }]}>
          <View style={styles.statCell}>
            <Text style={[styles.statValue, { color: colors.text }]}>{userProfile.age} yrs</Text>
            <Text style={[styles.statLabel, { color: colors.textFaint }]}>Age</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
          <View style={styles.statCell}>
            <Text style={[styles.statValue, { color: colors.text }]}>{userProfile.heightCm} cm</Text>
            <Text style={[styles.statLabel, { color: colors.textFaint }]}>Height</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
          <View style={styles.statCell}>
            <Text style={[styles.statValue, { color: colors.text }]}>
              {userProfile.targetSystolic}/{userProfile.targetDiastolic}
            </Text>
            <Text style={[styles.statLabel, { color: colors.textFaint }]}>BP Goal</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
          <View style={styles.statCell}>
            <Text style={[styles.statValue, { color: colors.text }]}>{userProfile.targetWaterMl} ml</Text>
            <Text style={[styles.statLabel, { color: colors.textFaint }]}>Water</Text>
          </View>
        </View>
      </View>

      {/* SECTION: CardioVitals Pro & Clinical Tools */}
      <Text style={[styles.sectionHeader, { color: colors.textFaint }]}>PRO SUBSCRIPTION & CLINICAL TOOLS</Text>
      <View style={[styles.groupCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <TouchableOpacity
          style={styles.rowItem}
          onPress={() => openPaywall()}
          activeOpacity={0.7}
        >
          <View style={[styles.rowIcon, { backgroundColor: isDark ? '#3b0d19' : '#ffe4e6' }]}>
            <Ionicons name="sparkles" size={18} color={colors.accent} />
          </View>
          <View style={styles.rowTextCol}>
            <Text style={[styles.rowTitle, { color: colors.text }]}>
              {isPro ? 'CardioVitals Pro Active' : 'Upgrade to CardioVitals Pro'}
            </Text>
            <Text style={[styles.rowSub, { color: colors.textMuted }]}>
              {isPro
                ? 'All Pro clinical features unlocked'
                : 'PDF reports, BLE sync, medication & family tools'}
            </Text>
          </View>
          <View style={[styles.statusBadge, isPro ? styles.badgeGreen : styles.badgeRed]}>
            <Text style={[styles.statusBadgeText, isPro ? styles.badgeTextGreen : styles.badgeTextRed]}>
              {isPro ? 'PRO' : 'UPGRADE'}
            </Text>
          </View>
        </TouchableOpacity>

        <View style={[styles.rowSeparator, { backgroundColor: colors.borderSubtle }]} />

        <TouchableOpacity
          style={styles.rowItem}
          onPress={onOpenMedications}
          activeOpacity={0.7}
        >
          <View style={[styles.rowIcon, { backgroundColor: isDark ? '#3b0d19' : '#fff1f2' }]}>
            <Ionicons name="medkit-outline" size={18} color={colors.accent} />
          </View>
          <View style={styles.rowTextCol}>
            <Text style={[styles.rowTitle, { color: colors.text }]}>Medication & BP Correlation</Text>
            <Text style={[styles.rowSub, { color: colors.textMuted }]}>
              {medications.length > 0
                ? `${medications.length} active prescription(s) tracked`
                : 'Track pills & compare BP response'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
        </TouchableOpacity>

        <View style={[styles.rowSeparator, { backgroundColor: colors.borderSubtle }]} />

        <TouchableOpacity
          style={styles.rowItem}
          onPress={onOpenCaregiver}
          activeOpacity={0.7}
        >
          <View style={[styles.rowIcon, { backgroundColor: isDark ? '#052e16' : '#dcfce7' }]}>
            <Ionicons name="people-outline" size={18} color="#10b981" />
          </View>
          <View style={styles.rowTextCol}>
            <Text style={[styles.rowTitle, { color: colors.text }]}>Caregiver & Family Sharing</Text>
            <Text style={[styles.rowSub, { color: colors.textMuted }]}>
              {caregiverShareCode
                ? `Active share code: ${caregiverShareCode}`
                : 'Share live BP summary with family'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
        </TouchableOpacity>
      </View>

      {/* SECTION: Account & Cloud Sync */}
      <Text style={[styles.sectionHeader, { color: colors.textFaint }]}>ACCOUNT & CLOUD SYNC</Text>
      <View style={[styles.groupCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {user ? (
          <>
            {isPro ? (
              <>
                <View style={styles.rowItem}>
                  <View style={[styles.rowIcon, { backgroundColor: isDark ? '#0c4a6e' : '#e0f2fe' }]}>
                    <Ionicons name="cloud-done-outline" size={18} color="#38bdf8" />
                  </View>
                  <View style={styles.rowTextCol}>
                    <Text style={[styles.rowTitle, { color: colors.text }]}>Firebase Cloud Sync</Text>
                    <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                      {syncStatus === 'syncing'
                        ? 'Syncing now...'
                        : syncStatus === 'synced'
                        ? `Last synced ${lastSyncedAt ? new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'just now'}`
                        : 'Sync error — tap Sync Now'}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.statusBadge,
                      syncStatus === 'synced'
                        ? styles.badgeGreen
                        : syncStatus === 'error'
                        ? styles.badgeRed
                        : styles.badgeBlue,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusBadgeText,
                        syncStatus === 'synced'
                          ? styles.badgeTextGreen
                          : syncStatus === 'error'
                          ? styles.badgeTextRed
                          : styles.badgeTextBlue,
                      ]}
                    >
                      {syncStatus === 'synced' ? 'SYNCED' : syncStatus === 'syncing' ? 'SYNCING' : 'RETRY'}
                    </Text>
                  </View>
                </View>

                <View style={[styles.rowSeparator, { backgroundColor: colors.borderSubtle }]} />

                <TouchableOpacity style={styles.rowItem} onPress={syncNow} activeOpacity={0.7}>
                  <View style={[styles.rowIcon, { backgroundColor: colors.cardAlt }]}>
                    <Ionicons name="sync-outline" size={18} color={colors.textSecondary} />
                  </View>
                  <View style={styles.rowTextCol}>
                    <Text style={[styles.rowTitle, { color: colors.text }]}>Sync Now</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
                </TouchableOpacity>
              </>
            ) : (
              <TouchableOpacity
                style={styles.rowItem}
                onPress={() => openPaywall('Encrypted Cloud Sync')}
                activeOpacity={0.7}
              >
                <View style={[styles.rowIcon, { backgroundColor: isDark ? '#451a03' : '#fef3c7' }]}>
                  <Ionicons name="cloud-offline-outline" size={18} color="#f59e0b" />
                </View>
                <View style={styles.rowTextCol}>
                  <Text style={[styles.rowTitle, { color: colors.text }]}>Cloud Sync Locked (Pro)</Text>
                  <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                    Data stays local on free plans · Upgrade to Pro to enable cloud sync
                  </Text>
                </View>
                <View style={[styles.statusBadge, styles.badgeRed]}>
                  <Text style={[styles.statusBadgeText, styles.badgeTextRed]}>PRO</Text>
                </View>
              </TouchableOpacity>
            )}

            <View style={[styles.rowSeparator, { backgroundColor: colors.borderSubtle }]} />

            <TouchableOpacity style={styles.rowItem} onPress={handleSignOut} activeOpacity={0.7}>
              <View style={[styles.rowIcon, { backgroundColor: colors.cardAlt }]}>
                <Ionicons name="log-out-outline" size={18} color={colors.textSecondary} />
              </View>
              <View style={styles.rowTextCol}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>Sign Out</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
            </TouchableOpacity>

            <View style={[styles.rowSeparator, { backgroundColor: colors.borderSubtle }]} />

            <TouchableOpacity
              style={styles.rowItem}
              onPress={() => {
                setDeleteError(null);
                setDeletePassword('');
                setDeleteModalOpen(true);
              }}
              activeOpacity={0.7}
            >
              <View style={[styles.rowIcon, { backgroundColor: isDark ? '#450a0a' : '#fef2f2' }]}>
                <Ionicons name="person-remove-outline" size={18} color="#ef4444" />
              </View>
              <View style={styles.rowTextCol}>
                <Text style={[styles.rowTitle, styles.destructiveText]}>Delete Account</Text>
                <Text style={[styles.rowSub, { color: colors.textMuted }]}>Permanently erase cloud records & login</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
            </TouchableOpacity>
          </>
        ) : (
          <TouchableOpacity
            style={styles.rowItem}
            onPress={onOpenAuthModal}
            disabled={!onOpenAuthModal}
            activeOpacity={0.7}
          >
            <View style={[styles.rowIcon, { backgroundColor: isDark ? '#0c4a6e' : '#e0f2fe' }]}>
              <Ionicons name="cloud-offline-outline" size={18} color="#38bdf8" />
            </View>
            <View style={styles.rowTextCol}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>
                {isPro ? 'Sign In to Activate Cloud Sync' : 'Sign In / Create Account'}
              </Text>
              <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                {isPro
                  ? 'Pro active in Guest Mode · Sign in or create an account to enable cloud sync'
                  : isConfigured
                  ? 'Data stays local · Upgrade to Pro and sign in or create an account to sync'
                  : 'Add Firebase keys to .env to activate cloud backup'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
          </TouchableOpacity>
        )}
      </View>

      {/* SECTION: Appearance & Health Preferences */}
      <Text style={[styles.sectionHeader, { color: colors.textFaint }]}>APPEARANCE & HEALTH PREFERENCES</Text>
      <View style={[styles.groupCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.rowItem}>
          <View style={[styles.rowIcon, { backgroundColor: isDark ? '#1e1b4b' : '#eef2ff' }]}>
            <Ionicons name={isDark ? 'moon' : 'sunny-outline'} size={18} color={isDark ? '#818cf8' : '#4f46e5'} />
          </View>
          <View style={styles.rowTextCol}>
            <Text style={[styles.rowTitle, { color: colors.text }]}>App Theme</Text>
            <Text style={[styles.rowSub, { color: colors.textMuted }]}>
              {themeMode === 'system'
                ? `Matches device (${isDark ? 'Dark' : 'Light'})`
                : themeMode === 'dark'
                ? 'Dark mode always on'
                : 'Light mode always on'}
            </Text>
          </View>
          <View style={[styles.themeSwitcher, { backgroundColor: colors.pillBg }]}>
            {(['light', 'dark', 'system'] as ThemeMode[]).map((m) => {
              const active = themeMode === m;
              return (
                <TouchableOpacity
                  key={m}
                  style={[
                    styles.themeOpt,
                    active && [styles.themeOptActive, { backgroundColor: colors.pillActiveBg }],
                  ]}
                  onPress={() => setThemeMode(m)}
                  activeOpacity={0.75}
                >
                  <Text
                    style={[
                      styles.themeOptText,
                      { color: colors.textMuted },
                      active && { color: colors.text, fontWeight: '800' },
                    ]}
                  >
                    {m === 'system' ? 'Auto' : m === 'light' ? 'Light' : 'Dark'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={[styles.rowSeparator, { backgroundColor: colors.borderSubtle }]} />

        <TouchableOpacity
          style={styles.rowItem}
          onPress={() => openProfileEditor('targets')}
          activeOpacity={0.7}
        >
          <View style={[styles.rowIcon, { backgroundColor: isDark ? '#052e16' : '#ecfdf5' }]}>
            <Ionicons name="speedometer-outline" size={18} color="#10b981" />
          </View>
          <View style={styles.rowTextCol}>
            <Text style={[styles.rowTitle, { color: colors.text }]}>Clinical Targets & Units</Text>
            <Text style={[styles.rowSub, { color: colors.textMuted }]}>
              {userProfile.units.glucose} · {userProfile.units.weight} · {userProfile.targetSteps.toLocaleString()} steps/day
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
        </TouchableOpacity>
      </View>

      {/* SECTION: Data & Storage */}
      <Text style={[styles.sectionHeader, { color: colors.textFaint }]}>DATA & PRIVACY</Text>
      <View style={[styles.groupCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <TouchableOpacity style={styles.rowItem} onPress={handleExportBackup} activeOpacity={0.7}>
          <View style={[styles.rowIcon, { backgroundColor: isDark ? '#1e3a8a' : '#eff6ff' }]}>
            <Ionicons name="share-outline" size={18} color={isDark ? '#60a5fa' : '#2563eb'} />
          </View>
          <View style={styles.rowTextCol}>
            <Text style={[styles.rowTitle, { color: colors.text }]}>Export JSON Backup</Text>
            <Text style={[styles.rowSub, { color: colors.textMuted }]}>Save a copy of all vitals and journal logs</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
        </TouchableOpacity>

        <View style={[styles.rowSeparator, { backgroundColor: colors.borderSubtle }]} />

        <TouchableOpacity style={styles.rowItem} onPress={handleImportBackup} activeOpacity={0.7}>
          <View style={[styles.rowIcon, { backgroundColor: isDark ? '#052e16' : '#ecfdf5' }]}>
            <Ionicons name="cloud-upload-outline" size={18} color="#10b981" />
          </View>
          <View style={styles.rowTextCol}>
            <Text style={[styles.rowTitle, { color: colors.text }]}>Import JSON Backup</Text>
            <Text style={[styles.rowSub, { color: colors.textMuted }]}>Restore vitals, meds & profile from a backup file</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
        </TouchableOpacity>

        <View style={[styles.rowSeparator, { backgroundColor: colors.borderSubtle }]} />

        <TouchableOpacity style={styles.rowItem} onPress={handleResetData} activeOpacity={0.7}>
          <View style={[styles.rowIcon, { backgroundColor: isDark ? '#450a0a' : '#fef2f2' }]}>
            <Ionicons name="trash-outline" size={18} color="#ef4444" />
          </View>
          <View style={styles.rowTextCol}>
            <Text style={[styles.rowTitle, styles.destructiveText]}>Clear Local Health Data</Text>
            <Text style={[styles.rowSub, { color: colors.textMuted }]}>Wipe all records on this device and start fresh</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
        </TouchableOpacity>

        {__DEV__ && (
          <>
            <View style={[styles.rowSeparator, { backgroundColor: colors.borderSubtle }]} />
            <TouchableOpacity
              style={styles.rowItem}
              onPress={() => {
                loadDemoSeedData();
                Alert.alert(
                  'Demo Data Loaded',
                  '30 days of realistic BP, pulse, sugar, lipids, habits, and medications have been loaded for screenshots.'
                );
              }}
              activeOpacity={0.7}
            >
              <View style={[styles.rowIcon, { backgroundColor: isDark ? '#451a03' : '#fef3c7' }]}>
                <Ionicons name="camera-outline" size={18} color="#f59e0b" />
              </View>
              <View style={styles.rowTextCol}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>DEV: Load Screenshot Demo Data</Text>
                <Text style={[styles.rowSub, { color: colors.textMuted }]}>Populate 30 days of realistic vitals for store screenshots</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
            </TouchableOpacity>
          </>
        )}
      </View>

      {/* SECTION: App & Clinical Legal */}
      <Text style={[styles.sectionHeader, { color: colors.textFaint }]}>ABOUT & CLINICAL LEGAL</Text>
      <View style={[styles.groupCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <TouchableOpacity
          style={styles.rowItem}
          onPress={handleCheckForUpdates}
          disabled={checkingUpdate}
          activeOpacity={0.7}
        >
          <View style={[styles.rowIcon, { backgroundColor: isDark ? '#0c4a6e' : '#f0f9ff' }]}>
            <Ionicons name="download-outline" size={18} color="#38bdf8" />
          </View>
          <View style={styles.rowTextCol}>
            <Text style={[styles.rowTitle, { color: colors.text }]}>
              {checkingUpdate ? 'Checking for Updates...' : 'Check for App Updates'}
            </Text>
            <Text style={[styles.rowSub, { color: colors.textMuted }]}>
              Channel: {Updates.channel || 'local-dev'} · Runtime {Updates.runtimeVersion || '1.0.0'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
        </TouchableOpacity>

        <View style={[styles.rowSeparator, { backgroundColor: colors.borderSubtle }]} />

        <TouchableOpacity
          style={styles.rowItem}
          onPress={() => setStandardsModalOpen(true)}
          activeOpacity={0.7}
        >
          <View style={[styles.rowIcon, { backgroundColor: isDark ? '#1e1b4b' : '#eef2ff' }]}>
            <Ionicons name="shield-checkmark-outline" size={18} color={isDark ? '#818cf8' : '#4f46e5'} />
          </View>
          <View style={styles.rowTextCol}>
            <Text style={[styles.rowTitle, { color: colors.text }]}>Clinical Reference Standards</Text>
            <Text style={[styles.rowSub, { color: colors.textMuted }]}>AHA/ACC 2017 BP · ADA Glucose · WHO BMI</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
        </TouchableOpacity>

        <View style={[styles.rowSeparator, { backgroundColor: colors.borderSubtle }]} />

        <TouchableOpacity
          style={styles.rowItem}
          onPress={() => setDisclaimerModalOpen(true)}
          activeOpacity={0.7}
        >
          <View style={[styles.rowIcon, { backgroundColor: isDark ? '#451a03' : '#fefce8' }]}>
            <Ionicons name="alert-circle-outline" size={18} color="#f59e0b" />
          </View>
          <View style={styles.rowTextCol}>
            <Text style={[styles.rowTitle, { color: colors.text }]}>Medical & Legal Disclaimer</Text>
            <Text style={[styles.rowSub, { color: colors.textMuted }]}>Sensors, BLE cuffs, reminders & emergency notice</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
        </TouchableOpacity>

        <View style={[styles.rowSeparator, { backgroundColor: colors.borderSubtle }]} />

        <TouchableOpacity
          style={styles.rowItem}
          onPress={() => setLegalDoc('privacy')}
          activeOpacity={0.7}
        >
          <View style={[styles.rowIcon, { backgroundColor: isDark ? '#0c4a6e' : '#f0f9ff' }]}>
            <Ionicons name="lock-closed-outline" size={18} color="#38bdf8" />
          </View>
          <View style={styles.rowTextCol}>
            <Text style={[styles.rowTitle, { color: colors.text }]}>Privacy Policy</Text>
            <Text style={[styles.rowSub, { color: colors.textMuted }]}>Offline privacy, Firebase sync & sensor handling</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
        </TouchableOpacity>

        <View style={[styles.rowSeparator, { backgroundColor: colors.borderSubtle }]} />

        <TouchableOpacity
          style={styles.rowItem}
          onPress={() => setLegalDoc('terms')}
          activeOpacity={0.7}
        >
          <View style={[styles.rowIcon, { backgroundColor: colors.cardAlt }]}>
            <Ionicons name="document-text-outline" size={18} color={colors.textSecondary} />
          </View>
          <View style={styles.rowTextCol}>
            <Text style={[styles.rowTitle, { color: colors.text }]}>Terms of Use (EULA)</Text>
            <Text style={[styles.rowSub, { color: colors.textMuted }]}>Subscription billing, trials & usage terms</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
        </TouchableOpacity>
      </View>

      <Text style={[styles.footerVersion, { color: colors.textFaint }]}>
        CardioVitals Pro · v1.0.0 ({Updates.channel || 'dev'}) · Fajostech / Femi Adeyemi
      </Text>

      {/* Dedicated Profile & Targets Editor Modal */}
      <ProfileEditModal
        visible={profileModalOpen}
        initialSection={profileModalSection}
        onClose={() => setProfileModalOpen(false)}
        onSaved={handleProfileSaved}
      />

      {/* Privacy Policy & Terms of Use Modal */}
      <LegalDocumentModal type={legalDoc} onClose={() => setLegalDoc(null)} />

      {/* Permanent Account Deletion Modal */}
      <Modal
        visible={deleteModalOpen}
        transparent={true}
        animationType="slide"
        onRequestClose={() => {
          if (!deletingAccount) setDeleteModalOpen(false);
        }}
      >
        <KeyboardAvoidingView
          style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.infoSheet, { backgroundColor: colors.card }]}>
            <View style={[styles.sheetHeader, { borderBottomColor: colors.border }]}>
              <View style={styles.sheetTitleRow}>
                <Ionicons name="warning" size={20} color="#ef4444" />
                <Text style={[styles.sheetTitle, { color: colors.text }]}>Delete Account Permanently</Text>
              </View>
              <TouchableOpacity
                onPress={() => !deletingAccount && setDeleteModalOpen(false)}
                style={[styles.sheetCloseBtn, { backgroundColor: colors.cardAlt }]}
              >
                <Ionicons name="close" size={20} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
            <View style={styles.sheetBody}>
              <View style={[styles.emergencyBox, { backgroundColor: isDark ? '#450a0a' : '#fef2f2', borderColor: isDark ? '#7f1d1d' : '#fecaca' }]}>
                <Text style={[styles.emergencyTitle, { color: isDark ? '#fca5a5' : '#b91c1c' }]}>This action cannot be undone</Text>
                <Text style={[styles.emergencyText, { color: isDark ? '#fecaca' : '#991b1b' }]}>
                  Deleting your account permanently removes your authentication login, all synced cloud vitals, medications, and active Caregiver Share Codes from our database, and clears local device data. Active store subscriptions must still be canceled in your Store Account Settings.
                </Text>
              </View>

              {deleteError && <Text style={styles.deleteErrText}>{deleteError}</Text>}

              <Text style={[styles.deleteInputLabel, { color: colors.textSecondary }]}>Password (required for security confirmation)</Text>
              <TextInput
                style={[styles.deleteInput, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                placeholder="Enter your account password"
                placeholderTextColor={colors.textFaint}
                secureTextEntry
                value={deletePassword}
                onChangeText={setDeletePassword}
                autoCapitalize="none"
              />

              <TouchableOpacity
                style={[styles.deleteConfirmBtn, deletingAccount && { opacity: 0.7 }]}
                onPress={handleConfirmDeleteAccount}
                disabled={deletingAccount}
                activeOpacity={0.85}
              >
                {deletingAccount ? (
                  <ActivityIndicator color="#ffffff" size="small" />
                ) : (
                  <Text style={styles.deleteConfirmText}>Permanently Delete My Account</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Clinical Reference Standards Modal */}
      <Modal
        visible={standardsModalOpen}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setStandardsModalOpen(false)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
          <View style={[styles.infoSheet, { backgroundColor: colors.card }]}>
            <View style={[styles.sheetHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>Clinical Reference Standards</Text>
              <TouchableOpacity
                onPress={() => setStandardsModalOpen(false)}
                style={[styles.sheetCloseBtn, { backgroundColor: colors.cardAlt }]}
              >
                <Ionicons name="close" size={20} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={styles.sheetBody} showsVerticalScrollIndicator={false}>
              <View style={[styles.refBlock, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}>
                <Text style={[styles.refTitle, { color: colors.text }]}>AHA / ACC 2017 Blood Pressure Guidelines</Text>
                <Text style={[styles.refText, { color: colors.textSecondary }]}>
                  Normal (&lt;120 and &lt;80 mmHg), Elevated (120–129 and &lt;80 mmHg), Stage 1 Hypertension (130–139 or 80–89 mmHg), Stage 2 Hypertension (≥140 or ≥90 mmHg), and Hypertensive Crisis (&gt;180 and/or &gt;120 mmHg).
                </Text>
              </View>
              <View style={[styles.refBlock, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}>
                <Text style={[styles.refTitle, { color: colors.text }]}>ADA 2024 Glycemic Thresholds</Text>
                <Text style={[styles.refText, { color: colors.textSecondary }]}>
                  Fasting glucose: Normal (&lt;100 mg/dL), Prediabetes (100–125 mg/dL), Diabetes (≥126 mg/dL). Postprandial (2h): Normal (&lt;140 mg/dL), Prediabetes (140–199 mg/dL), Diabetes (≥200 mg/dL).
                </Text>
              </View>
              <View style={[styles.refBlock, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}>
                <Text style={[styles.refTitle, { color: colors.text }]}>WHO Adult BMI Classification</Text>
                <Text style={[styles.refText, { color: colors.textSecondary }]}>
                  Underweight (&lt;18.5), Normal weight (18.5–24.9), Overweight (25.0–29.9), Obesity Class I (30.0–34.9), Class II (35.0–39.9), Class III (≥40.0).
                </Text>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Updated Medical & Legal Disclaimer Modal */}
      <Modal
        visible={disclaimerModalOpen}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setDisclaimerModalOpen(false)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
          <View style={[styles.infoSheet, { backgroundColor: colors.card }]}>
            <View style={[styles.sheetHeader, { borderBottomColor: colors.border }]}>
              <View style={styles.sheetTitleRow}>
                <Ionicons name="alert-circle" size={20} color="#f59e0b" />
                <Text style={[styles.sheetTitle, { color: colors.text }]}>Medical & Legal Disclaimer</Text>
              </View>
              <TouchableOpacity
                onPress={() => setDisclaimerModalOpen(false)}
                style={[styles.sheetCloseBtn, { backgroundColor: colors.cardAlt }]}
              >
                <Ionicons name="close" size={20} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={styles.sheetBody} showsVerticalScrollIndicator={false}>
              <View style={[styles.emergencyBox, { backgroundColor: isDark ? '#450a0a' : '#fef2f2', borderColor: isDark ? '#7f1d1d' : '#fecaca' }]}>
                <Text style={[styles.emergencyTitle, { color: isDark ? '#fca5a5' : '#b91c1c' }]}>Emergency Notice</Text>
                <Text style={[styles.emergencyText, { color: isDark ? '#fecaca' : '#991b1b' }]}>
                  If your blood pressure exceeds 180/120 mmHg or you experience chest pain, shortness of breath, numbness, vision changes, or difficulty speaking, call local emergency services immediately.
                </Text>
              </View>

              <View style={[styles.refBlock, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}>
                <Text style={[styles.refTitle, { color: colors.text }]}>1. Informational & Journaling Use Only</Text>
                <Text style={[styles.refText, { color: colors.textSecondary }]}>
                  CardioVitals Pro is a personal health tracking and wellness application. It is NOT a certified medical device and does not provide medical advice, diagnosis, or treatment. Always consult a qualified physician before changing medications or treatment plans.
                </Text>
              </View>

              <View style={[styles.refBlock, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}>
                <Text style={[styles.refTitle, { color: colors.text }]}>2. Blood Pressure & Bluetooth (BLE) Monitors</Text>
                <Text style={[styles.refText, { color: colors.textSecondary }]}>
                  This app cannot measure blood pressure using a smartphone camera or screen. Blood pressure values must be recorded from a clinically validated upper-arm sphygmomanometer—either entered manually or synced via a compatible Bluetooth (BLE) cuff. Measurement accuracy depends on the external hardware and proper cuff positioning.
                </Text>
              </View>

              <View style={[styles.refBlock, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}>
                <Text style={[styles.refTitle, { color: colors.text }]}>3. Optical Camera PPG Heart Rate Sensor</Text>
                <Text style={[styles.refText, { color: colors.textSecondary }]}>
                  The rear-camera and LED flash optical pulse detector (PPG) estimates heart rate for general wellness and informational tracking only. Accuracy can be affected by fingertip pressure, hand movement, ambient light, cold extremities, or irregular rhythms, and must not replace a clinical ECG or medical pulse oximeter.
                </Text>
              </View>

              <View style={[styles.refBlock, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}>
                <Text style={[styles.refTitle, { color: colors.text }]}>4. Medication & Measurement Alarms</Text>
                <Text style={[styles.refText, { color: colors.textSecondary }]}>
                  Scheduled reminders use local device notifications and depend on your device battery, notification permissions, and Do-Not-Disturb settings. Do not rely exclusively on mobile notifications for life-critical medication schedules.
                </Text>
              </View>

              <View style={[styles.refBlock, { backgroundColor: colors.cardAlt, borderColor: colors.border }]}>
                <Text style={[styles.refTitle, { color: colors.text }]}>5. Privacy, Offline Guest Mode & Cloud Sync</Text>
                <Text style={[styles.refText, { color: colors.textSecondary }]}>
                  In Offline Guest Mode, all health records remain strictly on your device—no cloud account or database record is created. When you choose to sign in with an account, your vitals are synced privately to Firebase Cloud Firestore protected by per-user access rules.
                </Text>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  themeSwitcher: {
    flexDirection: 'row',
    borderRadius: 10,
    padding: 3,
    gap: 2,
  },
  themeOpt: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  themeOptActive: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 1,
  },
  themeOptText: {
    fontSize: 11,
    fontWeight: '700',
  },
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  contentContainer: {
    padding: 16,
    paddingBottom: 110,
  },
  toastBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#dcfce7',
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 12,
    marginBottom: 12,
    gap: 6,
  },
  toastText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#15803d',
  },
  profileCard: {
    backgroundColor: '#ffffff',
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 18,
    shadowColor: '#0f172a',
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
    elevation: 2,
  },
  profileTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#e11d48',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  avatarText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '900',
  },
  profileIdentity: {
    flex: 1,
    minWidth: 0,
  },
  profileName: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0f172a',
  },
  profileEmail: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  editChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff1f2',
    borderWidth: 1,
    borderColor: '#fecdd3',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    gap: 4,
    flexShrink: 0,
  },
  editChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#e11d48',
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    paddingVertical: 10,
    marginTop: 14,
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a',
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#94a3b8',
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#e2e8f0',
  },
  sectionHeader: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.6,
    marginLeft: 6,
    marginBottom: 8,
  },
  groupCard: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 18,
    overflow: 'hidden',
  },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 12,
  },
  rowIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  rowTextCol: {
    flex: 1,
    minWidth: 0,
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
  },
  rowSub: {
    fontSize: 11.5,
    color: '#64748b',
    marginTop: 2,
  },
  destructiveText: {
    color: '#dc2626',
  },
  rowSeparator: {
    height: 1,
    backgroundColor: '#f1f5f9',
    marginLeft: 60,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
    flexShrink: 0,
  },
  badgeGreen: {
    backgroundColor: '#dcfce7',
  },
  badgeBlue: {
    backgroundColor: '#e0f2fe',
  },
  badgeRed: {
    backgroundColor: '#fee2e2',
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  badgeTextGreen: {
    color: '#15803d',
  },
  badgeTextBlue: {
    color: '#0369a1',
  },
  badgeTextRed: {
    color: '#b91c1c',
  },
  footerVersion: {
    fontSize: 11,
    color: '#94a3b8',
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 12,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  infoSheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '85%',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  sheetTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  sheetCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetBody: {
    padding: 20,
    paddingBottom: 36,
    gap: 14,
  },
  emergencyBox: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 12,
    padding: 13,
  },
  emergencyTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#b91c1c',
    marginBottom: 4,
  },
  emergencyText: {
    fontSize: 12,
    color: '#991b1b',
    lineHeight: 18,
  },
  refBlock: {
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  refTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 4,
  },
  refText: {
    fontSize: 12.5,
    color: '#475569',
    lineHeight: 19,
  },
  deleteErrText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#dc2626',
  },
  deleteInputLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
    textTransform: 'uppercase',
  },
  deleteInput: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 11,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
    color: '#0f172a',
  },
  deleteConfirmBtn: {
    backgroundColor: '#dc2626',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteConfirmText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
});
