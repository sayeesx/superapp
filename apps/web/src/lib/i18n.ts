export type SupportedLocale = 'en-IN' | 'hi-IN' | 'ml-IN';

export const COPY: Record<
  SupportedLocale,
  {
    localeLabel: string;
    navHome: string;
    navSearch: string;
    navMobility: string;
    navBookings: string;
    navProfile: string;
    searchPlaceholder: string;
    greeting: string;
    subGreeting: string;
    categoriesHeading: string;
    quickActionsHeading: string;
    signIn: string;
    bookNow: string;
    externalHandoff: string;
  }
> = {
  'en-IN': {
    localeLabel: 'EN',
    navHome: 'Home',
    navSearch: 'Search',
    navMobility: 'Rides',
    navBookings: 'Bookings',
    navProfile: 'Profile',
    searchPlaceholder: 'Try "Kozhikode to Kochi", "Airport taxi", "Biryani", "Hotels in Bengaluru"...',
    greeting: 'Every Indian journey, one honest app.',
    subGreeting: 'Compare compliant providers, verify fares before paying, and keep every ticket in one booking vault.',
    categoriesHeading: 'Explore services',
    quickActionsHeading: 'Quick actions',
    signIn: 'Sign in',
    bookNow: 'Review & book',
    externalHandoff: 'Open provider',
  },
  'hi-IN': {
    localeLabel: 'हिं',
    navHome: 'होम',
    navSearch: 'खोजें',
    navMobility: 'राइड्स',
    navBookings: 'बुकिंग्स',
    navProfile: 'प्रोफ़ाइल',
    searchPlaceholder: '"कोझिकोड से कोच्चि", "एयरपोर्ट टैक्सी", "बिरयानी", "बेंगलुरु होटल" खोजें...',
    greeting: 'भारत की हर यात्रा, एक पारदर्शी ऐप।',
    subGreeting: 'सत्यापित प्रदाताओं की तुलना करें, भुगतान से पहले किराया जांचें और सभी टिकट एक जगह रखें।',
    categoriesHeading: 'सेवाएँ चुनें',
    quickActionsHeading: 'त्वरित बुकिंग',
    signIn: 'साइन इन',
    bookNow: 'समीक्षा और बुकिंग',
    externalHandoff: 'प्रदाता खोलें',
  },
  'ml-IN': {
    localeLabel: 'മല',
    navHome: 'ഹോം',
    navSearch: 'തിരയുക',
    navMobility: 'യാത്രകൾ',
    navBookings: 'ബുക്കിംഗുകൾ',
    navProfile: 'പ്രൊഫൈൽ',
    searchPlaceholder: '"കോഴിക്കോട് - കൊച്ചി ബസ്", "എയർപോർട്ട് ടാക്സി", "ബിരിയാണി" തിരയുക...',
    greeting: 'എല്ലാ ഇന്ത്യൻ യാത്രകൾക്കും ഒരു സുതാര്യമായ ആപ്പ്.',
    subGreeting: 'അംഗീകൃത സേവനദാതാക്കളെ താരതമ്യം ചെയ്യുക, പണമടയ്ക്കും മുൻപ് നിരക്ക് ഉറപ്പാക്കുക.',
    categoriesHeading: 'സേവനങ്ങൾ',
    quickActionsHeading: 'വേഗത്തിലുള്ള ബുക്കിംഗ്',
    signIn: 'സൈൻ ഇൻ',
    bookNow: 'ബുക്ക് ചെയ്യുക',
    externalHandoff: 'ദാതാവിനെ തുറക്കുക',
  },
};
