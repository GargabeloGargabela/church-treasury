(function (root) {
  'use strict';

  const CONFIG = {
    OWNER_EMAIL: 'ggargabela@gmail.com',
    // Firebase web-app config. These values are public by design: security comes from firestore.rules.
    FIREBASE_CONFIG: {
      apiKey: 'AIzaSyDDILsGfMdwH_TxhIj3A2hx4Sao1ag4Bp4',
      authDomain: 'church-treasury-1521e.firebaseapp.com',
      projectId: 'church-treasury-1521e',
      storageBucket: 'church-treasury-1521e.firebasestorage.app',
      messagingSenderId: '233796130719',
      appId: '1:233796130719:web:c21e2243a54c77157dcfaa'
    },
    STORAGE_KEY: 'church_treasury_pwa_clean_v3',
    MONTHS_AR: [
      'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
      'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
    ],
    DONATION_CATEGORIES: [
      'تبرع عام للخدمة', 'دعم رحلة / مؤتمر', 'مساعدات وافتقاد',
      'هدايا وحفلات', 'تجهيزات وأدوات', 'أخرى'
    ],
    EXPENSE_CATEGORIES: [
      'هدايا ومسابقات', 'رحلات ومؤتمرات', 'أدوات وقرطاسية ومطبوعات',
      'ضيافة ومأكولات', 'افتقاد ومساعدات', 'صيانة وتجهيزات',
      'مواصلات وانتقالات', 'أخرى'
    ]
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = CONFIG;
  else { root.ChurchApp = root.ChurchApp || {}; root.ChurchApp.Config = CONFIG; }
})(typeof window !== 'undefined' ? window : globalThis);
