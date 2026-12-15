import React, { useState } from 'react';
import {
  StyleSheet,
  View,
  ScrollView,
  Modal,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { SubscriptionProvider, useSubscription } from './src/context/SubscriptionContext';
import { HealthProvider, useHealth } from './src/context/HealthContext';
import { AuthScreen } from './src/components/AuthScreen';
import { PaywallModal } from './src/components/PaywallModal';
import { MedicationCorrelationModal } from './src/components/MedicationCorrelationModal';
import { CaregiverSharingModal } from './src/components/CaregiverSharingModal';
import { Header } from './src/components/Header';
import { BottomTabBar } from './src/components/BottomTabBar';
import { VitalsHeroCard } from './src/components/VitalsHeroCard';
import { TrendChart } from './src/components/TrendChart';
import { AnalysisCard } from './src/components/AnalysisCard';
import { HistoryList } from './src/components/HistoryList';
import { ChallengesView } from './src/components/ChallengesView';
import { InsightsView } from './src/components/InsightsView';
import { RemindersView } from './src/components/RemindersView';
import { SettingsView } from './src/components/SettingsView';
import { AddVitalModal } from './src/components/AddVitalModal';
import { PPGHeartRateModal } from './src/components/PPGHeartRateModal';
import { FoodScannerModal } from './src/components/FoodScannerModal';
import { MedicalReportModal } from './src/components/MedicalReportModal';
import { BluetoothDeviceModal } from './src/components/BluetoothDeviceModal';

function MainApp() {
  const { colors } = useTheme();
  const { user, isGuest, authLoading } = useAuth();
  const { requirePro } = useSubscription();
  const { bpRecords } = useHealth();
  const [currentTab, setCurrentTab] = useState<string>('dashboard');

  // Modals state
  const [addVitalOpen, setAddVitalOpen] = useState(false);
  const [addVitalTab, setAddVitalTab] = useState<'bp' | 'hr' | 'sugar' | 'weight' | 'cholesterol' | 'water'>('bp');
  const [ppgOpen, setPpgOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [bleOpen, setBleOpen] = useState(false);
  const [medsOpen, setMedsOpen] = useState(false);
  const [caregiverOpen, setCaregiverOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  if (authLoading) {
    return (
      <SafeAreaView style={[styles.loadingScreen, { backgroundColor: colors.bg }]}>
        <StatusBar style={colors.statusBarStyle} />
        <ActivityIndicator size="large" color="#e11d48" />
      </SafeAreaView>
    );
  }

  // Show login / guest welcome screen on first launch until user signs in or chooses offline guest mode
  if (!user && !isGuest) {
    return (
      <>
        <StatusBar style={colors.statusBarStyle} />
        <AuthScreen />
      </>
    );
  }

  const handleOpenAddModal = (tab?: 'bp' | 'hr' | 'sugar' | 'weight' | 'cholesterol' | 'water') => {
    setAddVitalTab(tab || 'bp');
    setAddVitalOpen(true);
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.headerBg }]} edges={['top', 'left', 'right']}>
      <StatusBar style={colors.statusBarStyle} />
      
      {/* Top Application Header */}
      <Header
        onOpenAddModal={() => handleOpenAddModal('bp')}
        onOpenPPG={() => setPpgOpen(true)}
        onOpenScanner={() => requirePro('Food & Sodium Barcode Scanner', () => setScannerOpen(true))}
        onOpenReport={() => requirePro('Doctor PDF Clinical Reports', () => setReportOpen(true))}
        onOpenBluetooth={() => requirePro('Bluetooth Cuff & HR Sync', () => setBleOpen(true))}
      />

      {/* Main Content Area */}
      <View style={[styles.content, { backgroundColor: colors.bg }]}>
        {currentTab === 'dashboard' && (
          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            <VitalsHeroCard
              onOpenAddModal={handleOpenAddModal}
              onOpenPPG={() => setPpgOpen(true)}
            />
            <AnalysisCard records={bpRecords} />
            <TrendChart records={bpRecords} />
          </ScrollView>
        )}

        {currentTab === 'trends' && (
          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            <TrendChart records={bpRecords} />
            <AnalysisCard records={bpRecords} />
          </ScrollView>
        )}

        {currentTab === 'history' && <HistoryList />}

        {currentTab === 'challenges' && <ChallengesView />}

        {currentTab === 'insights' && <InsightsView />}

        {currentTab === 'reminders' && <RemindersView />}

        {currentTab === 'settings' && (
          <SettingsView
            onOpenAuthModal={() => setAuthModalOpen(true)}
            onOpenMedications={() =>
              requirePro('Medication Adherence & BP Correlation', () => setMedsOpen(true))
            }
            onOpenCaregiver={() =>
              requirePro('Caregiver & Family Live Sharing', () => setCaregiverOpen(true))
            }
          />
        )}
      </View>

      {/* Persistent Bottom Floating Navigation */}
      <BottomTabBar currentTab={currentTab} onSelectTab={setCurrentTab} />

      {/* Action Modals */}
      {addVitalOpen && (
        <AddVitalModal
          initialTab={addVitalTab}
          onClose={() => setAddVitalOpen(false)}
        />
      )}

      {ppgOpen && (
        <PPGHeartRateModal onClose={() => setPpgOpen(false)} />
      )}

      {scannerOpen && (
        <FoodScannerModal onClose={() => setScannerOpen(false)} />
      )}

      {reportOpen && (
        <MedicalReportModal onClose={() => setReportOpen(false)} />
      )}

      {bleOpen && (
        <BluetoothDeviceModal onClose={() => setBleOpen(false)} />
      )}

      <MedicationCorrelationModal visible={medsOpen} onClose={() => setMedsOpen(false)} />

      <CaregiverSharingModal visible={caregiverOpen} onClose={() => setCaregiverOpen(false)} />

      <PaywallModal />

      {authModalOpen && (
        <Modal visible={true} animationType="slide">
          <AuthScreen isModal={true} onClose={() => setAuthModalOpen(false)} />
        </Modal>
      )}
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <SubscriptionProvider>
            <HealthProvider>
              <MainApp />
            </HealthProvider>
          </SubscriptionProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loadingScreen: {
    flex: 1,
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
  },
  safeArea: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  content: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 100,
    gap: 14,
  },
});
