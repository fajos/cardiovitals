export interface LegalSection {
  heading: string;
  body: string;
}

export const LEGAL_URLS = {
  privacyPolicy:
    process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL ||
    'https://fajos.github.io/cardiovitals/privacy.html',
  termsOfUse:
    process.env.EXPO_PUBLIC_TERMS_OF_USE_URL ||
    'https://fajos.github.io/cardiovitals/terms.html',
  developerName: 'Fajostech / Femi Adeyemi',
  supportEmail: 'support@fajostech.com',
  effectiveDate: 'December 15, 2026',
};

export const PRIVACY_POLICY_SECTIONS: LegalSection[] = [
  {
    heading: '1. Overview & Commitment to Health Privacy',
    body: 'CardioVitals Pro ("the App"), developed by Fajostech / Femi Adeyemi, is designed with an offline-first privacy architecture. We respect the sensitivity of your personal health data and never sell, rent, or trade your vitals to advertisers or data brokers.',
  },
  {
    heading: '2. Offline Guest Mode (Zero Cloud Collection)',
    body: 'When you choose "Continue Offline as Guest", all blood pressure, heart rate, blood glucose, cholesterol, weight, hydration, habits, and reminder data remain strictly on your device. No cloud account is created, and zero health records are transmitted to external servers.',
  },
  {
    heading: '3. Account & Cloud Sync (Firebase)',
    body: 'If you voluntarily create an account or sign in, we collect your email address and display name via Firebase Authentication solely to authenticate you and synchronize your health records privately to Cloud Firestore under strict per-user access rules (only your authenticated account can read or write your records).',
  },
  {
    heading: '4. Camera, Flashlight (PPG) & Bluetooth Sensors',
    body: 'Optical camera PPG heart rate analysis processes video frames strictly in real time on your device memory to extract light-intensity changes. Video frames and photos are NEVER saved, stored, or uploaded. Bluetooth (BLE) permissions are used solely to discover and read measurements from nearby medical cuffs and heart rate monitors you explicitly pair.',
  },
  {
    heading: '5. Caregiver & Family Sharing',
    body: 'If you enable Caregiver Sharing, a read-only summary snapshot (latest BP, 7-day average, recent readings, and active medication names) is stored under a 6-character code you choose to share. You can revoke and permanently delete that shared snapshot at any time from Settings.',
  },
  {
    heading: '6. Subscriptions & Billing (RevenueCat)',
    body: 'In-app purchases and subscriptions are processed by your device’s official app store and managed via RevenueCat. We receive only anonymous or account-linked subscription entitlement status—we never see or store your payment card or banking details.',
  },
  {
    heading: '7. Your Data Rights & Deletion',
    body: 'You may export a full JSON backup or CSV/PDF copy of your records at any time from Settings. You can clear all local data instantly via Settings → Clear Local Health Data, or request full cloud account deletion by contacting support@fajostech.com.',
  },
];

export const TERMS_OF_USE_SECTIONS: LegalSection[] = [
  {
    heading: '1. Acceptance of Terms',
    body: 'By downloading, installing, or using CardioVitals Pro (com.fajostech.cardiovitals), you agree to be bound by these Terms of Use and our Privacy Policy. If you do not agree, please discontinue use of the App.',
  },
  {
    heading: '2. Not a Medical Device (Clinical Disclaimer)',
    body: 'CardioVitals Pro is provided solely for personal health journaling, tracking, and informational wellness purposes. It is NOT a medical device and does not diagnose, treat, cure, or prevent hypertension, arrhythmia, diabetes, or any medical condition. The App cannot measure blood pressure via a phone camera—blood pressure must be measured with a clinically validated cuff. Always seek advice from a qualified physician and call emergency services immediately for readings above 180/120 mmHg or acute symptoms.',
  },
  {
    heading: '3. Subscriptions, Free Trials & Auto-Renewal',
    body: 'CardioVitals Pro offers optional Pro subscriptions (Monthly and Annual) and a one-time Lifetime Access purchase. Payment is charged to your store account upon confirmation of purchase. Where offered, a 7-day free trial automatically converts to a paid subscription unless canceled at least 24 hours before the end of the trial. Subscriptions automatically renew unless auto-renew is turned off at least 24 hours before the end of the current billing period. You can manage or cancel subscriptions anytime in your Store Account Settings.',
  },
  {
    heading: '4. Accuracy of Sensors, Alarms & Third-Party Devices',
    body: 'Optical camera PPG readings are wellness estimates subject to finger pressure, lighting, and movement. Bluetooth (BLE) cuff accuracy depends on the third-party hardware manufacturer. Local medication and measurement alarms rely on your device OS settings and battery; do not rely solely on mobile notifications for life-critical medication schedules.',
  },
  {
    heading: '5. User Responsibilities & Account Security',
    body: 'You are responsible for maintaining the confidentiality of your account credentials and any Caregiver Share Code you distribute to family members or physicians.',
  },
  {
    heading: '6. Limitation of Liability',
    body: 'To the fullest extent permitted by applicable law, Fajostech / Femi Adeyemi and its contributors shall not be liable for any indirect, incidental, consequential, or health-related damages arising from use or inability to use the App, reliance on wellness estimates, or missed notifications.',
  },
  {
    heading: '7. Contact Information',
    body: 'For questions regarding these Terms of Use, billing, or account support, contact us at support@fajostech.com.',
  },
];
