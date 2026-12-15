import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { Platform, Alert } from 'react-native';
import { useAuth } from './AuthContext';

export const PRO_ENTITLEMENT_ID = 'pro';

export interface SubscriptionPackage {
  identifier: string;
  packageType: 'MONTHLY' | 'ANNUAL' | 'LIFETIME' | 'CUSTOM';
  title: string;
  priceString: string;
  subtitle: string;
  badge?: string;
  rcPackage?: any; // Raw RevenueCat PurchasesPackage
}

const FALLBACK_PACKAGES: SubscriptionPackage[] = [
  {
    identifier: '$rc_annual',
    packageType: 'ANNUAL',
    title: 'Annual Pro',
    priceString: '$29.99 / yr',
    subtitle: '7-day free trial · ~$2.50/mo',
    badge: 'BEST VALUE',
  },
  {
    identifier: '$rc_monthly',
    packageType: 'MONTHLY',
    title: 'Monthly Pro',
    priceString: '$4.99 / mo',
    subtitle: 'Cancel anytime',
  },
  {
    identifier: '$rc_lifetime',
    packageType: 'LIFETIME',
    title: 'Lifetime Access',
    priceString: '$59.99',
    subtitle: 'One-time payment · Own forever',
  },
];

interface SubscriptionContextType {
  isPro: boolean;
  isConfigured: boolean;
  billingEnvironment: 'test' | 'production' | 'unconfigured';
  loading: boolean;
  packages: SubscriptionPackage[];
  paywallVisible: boolean;
  paywallFeature: string | null;
  openPaywall: (featureLabel?: string) => void;
  closePaywall: () => void;
  purchasePackage: (pkg: SubscriptionPackage) => Promise<boolean>;
  restorePurchases: () => Promise<boolean>;
  requirePro: (featureLabel: string, onAllowed: () => void) => void;
  devTogglePro: () => void;
}

const SubscriptionContext = createContext<SubscriptionContextType | undefined>(undefined);

function getPurchasesSdk(): any | null {
  if (Platform.OS === 'web') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require('react-native-purchases');
    return mod?.default || mod || null;
  } catch {
    return null;
  }
}

export const SubscriptionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();

  const [isPro, setIsPro] = useState(false);
  const [loading, setLoading] = useState(false);
  const [packages, setPackages] = useState<SubscriptionPackage[]>(FALLBACK_PACKAGES);
  const [paywallVisible, setPaywallVisible] = useState(false);
  const [paywallFeature, setPaywallFeature] = useState<string | null>(null);
  const [rcReady, setRcReady] = useState(false);

  const appEnv = process.env.EXPO_PUBLIC_APP_ENV || (__DEV__ ? 'development' : 'production');
  const isProductionEnv = !__DEV__ && appEnv === 'production';

  const testKey = process.env.EXPO_PUBLIC_REVENUECAT_TEST_KEY || '';
  const prodPlatformKey =
    Platform.OS === 'ios'
      ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY || ''
      : Platform.OS === 'android'
      ? process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY || ''
      : '';

  const isValidKey = (k: string) => Boolean(k && !k.includes('your_revenuecat'));

  // Automatically select Test Store key in development/preview, and Production store key in production builds
  const apiKey =
    Platform.OS === 'web'
      ? ''
      : isProductionEnv
      ? isValidKey(prodPlatformKey)
        ? prodPlatformKey
        : ''
      : isValidKey(testKey)
      ? testKey
      : isValidKey(prodPlatformKey)
      ? prodPlatformKey
      : '';

  const isConfigured = Boolean(apiKey && Platform.OS !== 'web');
  const billingEnvironment: 'test' | 'production' | 'unconfigured' = !isConfigured
    ? 'unconfigured'
    : apiKey.startsWith('test_')
    ? 'test'
    : 'production';

  const mapRcOfferings = (offerings: any): SubscriptionPackage[] => {
    const avail: any[] = offerings?.current?.availablePackages || [];
    if (avail.length === 0) return FALLBACK_PACKAGES;

    return avail.map((p) => {
      const type = (p.packageType || 'CUSTOM') as SubscriptionPackage['packageType'];
      const isAnnual = type === 'ANNUAL' || p.identifier?.includes('annual');
      const isLifetime = type === 'LIFETIME' || p.identifier?.includes('lifetime');
      return {
        identifier: p.identifier,
        packageType: isAnnual ? 'ANNUAL' : isLifetime ? 'LIFETIME' : 'MONTHLY',
        title: p.product?.title || (isAnnual ? 'Annual Pro' : isLifetime ? 'Lifetime Access' : 'Monthly Pro'),
        priceString: p.product?.priceString || '$5.99',
        subtitle:
          p.product?.description ||
          (isAnnual ? '7-day free trial' : isLifetime ? 'One-time purchase' : 'Cancel anytime'),
        badge: isAnnual ? 'BEST VALUE' : undefined,
        rcPackage: p,
      };
    });
  };

  // Initialize RevenueCat SDK once on native
  useEffect(() => {
    if (!isConfigured) return;
    const Purchases = getPurchasesSdk();
    if (!Purchases) return;

    let cancelled = false;

    async function initRc() {
      try {
        if (__DEV__ && Purchases.LOG_LEVEL) {
          Purchases.setLogLevel(Purchases.LOG_LEVEL.WARN);
        }
        Purchases.configure({ apiKey, appUserID: user?.uid || undefined });
        setRcReady(true);

        const [customerInfo, offerings] = await Promise.all([
          Purchases.getCustomerInfo(),
          Purchases.getOfferings(),
        ]);

        if (cancelled) return;
        const active = Boolean(customerInfo?.entitlements?.active?.[PRO_ENTITLEMENT_ID]);
        setIsPro(active);
        setPackages(mapRcOfferings(offerings));

        Purchases.addCustomerInfoUpdateListener((info: any) => {
          setIsPro(Boolean(info?.entitlements?.active?.[PRO_ENTITLEMENT_ID]));
        });
      } catch (e) {
        console.warn('RevenueCat init warning:', e);
      }
    }

    initRc();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isConfigured]);

  // Link Firebase UID with RevenueCat when user signs in/out
  useEffect(() => {
    if (!rcReady || !isConfigured) return;
    const Purchases = getPurchasesSdk();
    if (!Purchases) return;

    async function syncIdentity() {
      try {
        if (user?.uid) {
          const { customerInfo } = await Purchases.logIn(user.uid);
          setIsPro(Boolean(customerInfo?.entitlements?.active?.[PRO_ENTITLEMENT_ID]));
        } else {
          const isAnon = await Purchases.isAnonymous();
          if (!isAnon) {
            const customerInfo = await Purchases.logOut();
            setIsPro(Boolean(customerInfo?.entitlements?.active?.[PRO_ENTITLEMENT_ID]));
          }
        }
      } catch {
        // ignore identity sync warnings
      }
    }
    syncIdentity();
  }, [user?.uid, rcReady, isConfigured]);

  const openPaywall = useCallback((featureLabel?: string) => {
    setPaywallFeature(featureLabel || null);
    setPaywallVisible(true);
  }, []);

  const closePaywall = useCallback(() => {
    setPaywallVisible(false);
    setPaywallFeature(null);
  }, []);

  const requirePro = useCallback(
    (featureLabel: string, onAllowed: () => void) => {
      if (isPro) {
        onAllowed();
      } else {
        openPaywall(featureLabel);
      }
    },
    [isPro, openPaywall]
  );

  const purchasePackage = async (pkg: SubscriptionPackage): Promise<boolean> => {
    if (!isConfigured || !pkg.rcPackage) {
      Alert.alert(
        'RevenueCat Setup Needed',
        'Add EXPO_PUBLIC_REVENUECAT_IOS_KEY and EXPO_PUBLIC_REVENUECAT_ANDROID_KEY to .env and configure your App Store / Play Store products in RevenueCat to process real purchases.'
      );
      return false;
    }

    const Purchases = getPurchasesSdk();
    if (!Purchases) return false;

    setLoading(true);
    try {
      const { customerInfo } = await Purchases.purchasePackage(pkg.rcPackage);
      const active = Boolean(customerInfo?.entitlements?.active?.[PRO_ENTITLEMENT_ID]);
      setIsPro(active);
      if (active) {
        closePaywall();
        Alert.alert('Welcome to CardioVitals Pro!', 'All Pro features are now unlocked.');
      }
      return active;
    } catch (e: any) {
      if (!e?.userCancelled) {
        Alert.alert('Purchase Failed', e?.message || 'Unable to complete purchase.');
      }
      return false;
    } finally {
      setLoading(false);
    }
  };

  const restorePurchases = async (): Promise<boolean> => {
    if (!isConfigured) {
      Alert.alert('RevenueCat Not Configured', 'Configure RevenueCat API keys in .env to restore store purchases.');
      return false;
    }
    const Purchases = getPurchasesSdk();
    if (!Purchases) return false;

    setLoading(true);
    try {
      const customerInfo = await Purchases.restorePurchases();
      const active = Boolean(customerInfo?.entitlements?.active?.[PRO_ENTITLEMENT_ID]);
      setIsPro(active);
      if (active) {
        closePaywall();
        Alert.alert('Purchases Restored', 'Your CardioVitals Pro subscription is active.');
      } else {
        Alert.alert('No Active Subscription', 'No previous Pro purchase was found for this store account.');
      }
      return active;
    } catch (e: any) {
      Alert.alert('Restore Failed', e?.message || 'Unable to restore purchases.');
      return false;
    } finally {
      setLoading(false);
    }
  };

  const devTogglePro = () => {
    if (__DEV__) {
      setIsPro((prev) => !prev);
    }
  };

  return (
    <SubscriptionContext.Provider
      value={{
        isPro,
        isConfigured,
        billingEnvironment,
        loading,
        packages,
        paywallVisible,
        paywallFeature,
        openPaywall,
        closePaywall,
        purchasePackage,
        restorePurchases,
        requirePro,
        devTogglePro,
      }}
    >
      {children}
    </SubscriptionContext.Provider>
  );
};

export const useSubscription = () => {
  const ctx = useContext(SubscriptionContext);
  if (!ctx) {
    throw new Error('useSubscription must be used within a SubscriptionProvider');
  }
  return ctx;
};
