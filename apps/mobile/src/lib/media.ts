import type { ImageSourcePropType } from 'react-native';

/**
 * Local compressed transparent PNG assets (3D Careem/Swiggy category icons + Swiggy round food plates).
 */
export const CATEGORY_3D_ICONS: Record<string, ImageSourcePropType> = {
  mobility: require('../../assets/images/cat-rides.png'),
  food: require('../../assets/images/cat-food.png'),
  shopping: require('../../assets/images/cat-instamart.png'),
  entertainment: require('../../assets/images/cat-scenes.png'),
  travel_bus: require('../../assets/images/cat-bus.png'),
  travel_hotel: require('../../assets/images/cat-hotel.png'),
  travel_flight: require('../../assets/images/cat-flight.png'),
  public_transit: require('../../assets/images/cat-metro.png'),
  travel_train: require('../../assets/images/cat-metro.png'),
};

/**
 * Real studio aircraft vertical tail fin cutouts for Indian carriers (ixigo-style search cards).
 */
export const AIRLINE_TAIL_ICONS: Record<'6E' | 'AI' | 'QP' | 'IX' | 'SG', ImageSourcePropType> = {
  '6E': require('../../assets/images/tail-indigo.png'),
  AI: require('../../assets/images/tail-airindia.png'),
  QP: require('../../assets/images/tail-akasa.png'),
  IX: require('../../assets/images/tail-aix.png'),
  SG: require('../../assets/images/tail-spicejet.png'),
};

/**
 * Official downloaded company, airport, mall, cinema, and transit brand logos.
 */
export const BRAND_LOGOS = {
  cial: require('../../assets/logos/logo-cial.png') as ImageSourcePropType,
  lulu: require('../../assets/logos/logo-lulu.png') as ImageSourcePropType,
  blr: require('../../assets/logos/logo-blr.png') as ImageSourcePropType,
  csmia: require('../../assets/logos/logo-csmia.png') as ImageSourcePropType,
  dial: require('../../assets/logos/logo-dial.png') as ImageSourcePropType,
  aai: require('../../assets/logos/logo-aai.png') as ImageSourcePropType,
  hyd: require('../../assets/logos/logo-hyd.png') as ImageSourcePropType,
  goi: require('../../assets/logos/logo-goi.png') as ImageSourcePropType,
  hilite: require('../../assets/logos/logo-hilite.png') as ImageSourcePropType,
  dlf: require('../../assets/logos/logo-dlf.png') as ImageSourcePropType,
  phoenix: require('../../assets/logos/logo-phoenix.png') as ImageSourcePropType,
  infopark: require('../../assets/logos/logo-infopark.png') as ImageSourcePropType,
  pvr: require('../../assets/logos/logo-pvr.png') as ImageSourcePropType,
  cinepolis: require('../../assets/logos/logo-cinepolis.png') as ImageSourcePropType,
  bookmyshow: require('../../assets/logos/logo-bookmyshow.png') as ImageSourcePropType,
  kochimetro: require('../../assets/logos/logo-kochimetro.png') as ImageSourcePropType,
  watermetro: require('../../assets/logos/logo-watermetro.png') as ImageSourcePropType,
  irctc: require('../../assets/logos/logo-irctc.png') as ImageSourcePropType,
  uber: require('../../assets/logos/logo-uber.png') as ImageSourcePropType,
  ola: require('../../assets/logos/logo-ola.png') as ImageSourcePropType,
  ondc: require('../../assets/logos/logo-ondc.png') as ImageSourcePropType,
  redbus: require('../../assets/logos/logo-redbus.png') as ImageSourcePropType,
  swiggy: require('../../assets/logos/logo-swiggy.png') as ImageSourcePropType,
  indigo: require('../../assets/logos/logo-indigo.png') as ImageSourcePropType,
  taj: require('../../assets/logos/logo-taj.png') as ImageSourcePropType,
} as const;

/**
 * Intrinsic width/height aspect ratios measured from each transparent partner PNG
 * so wordmarks render directly on poster surfaces with matched optical height.
 */
const PARTNER_LOGO_ASPECT_RATIOS = new Map<ImageSourcePropType, number>([
  [BRAND_LOGOS.pvr, 192 / 32],
  [BRAND_LOGOS.cinepolis, 192 / 52],
  [BRAND_LOGOS.bookmyshow, 192 / 55],
  [BRAND_LOGOS.uber, 192 / 67],
  [BRAND_LOGOS.ola, 192 / 76],
  [BRAND_LOGOS.kochimetro, 192 / 88],
  [BRAND_LOGOS.indigo, 192 / 53],
  [BRAND_LOGOS.redbus, 192 / 127],
]);

export function getPartnerLogoAspectRatio(source: ImageSourcePropType): number {
  return PARTNER_LOGO_ASPECT_RATIOS.get(source) ?? 3.0;
}

export const AIRPORT_LOGOS: Record<string, ImageSourcePropType> = {
  COK: BRAND_LOGOS.cial,
  TRV: BRAND_LOGOS.aai,
  CCJ: BRAND_LOGOS.aai,
  CNN: BRAND_LOGOS.aai,
  BLR: BRAND_LOGOS.blr,
  BOM: BRAND_LOGOS.csmia,
  DEL: BRAND_LOGOS.dial,
  HYD: BRAND_LOGOS.hyd,
  MAA: BRAND_LOGOS.aai,
  GOI: BRAND_LOGOS.goi,
};

export function getCompanyLogo(nameOrCode: string): ImageSourcePropType {
  const upper = nameOrCode.toUpperCase();
  if (upper.includes('EXPRESS') || upper.includes('IX-')) return AIRLINE_TAIL_ICONS.IX;
  if (upper.includes('INDIGO') || upper.includes('6E')) return AIRLINE_TAIL_ICONS['6E'];
  if (upper.includes('AIR INDIA') || upper.includes('AI-')) return AIRLINE_TAIL_ICONS.AI;
  if (upper.includes('AKASA') || upper.includes('QP')) return AIRLINE_TAIL_ICONS.QP;
  if (upper.includes('SPICEJET') || upper.includes('SG-')) return AIRLINE_TAIL_ICONS.SG;
  if (upper.includes('PVR')) return BRAND_LOGOS.pvr;
  if (upper.includes('CINEPOLIS') || upper.includes('CINÉPOLIS')) return BRAND_LOGOS.cinepolis;
  if (upper.includes('BOOKMYSHOW') || upper.includes('CINEMA')) return BRAND_LOGOS.bookmyshow;
  if (upper.includes('UBER')) return BRAND_LOGOS.uber;
  if (upper.includes('OLA')) return BRAND_LOGOS.ola;
  if (upper.includes('WATER METRO')) return BRAND_LOGOS.watermetro;
  if (upper.includes('METRO') || upper.includes('TRANSIT') || upper.includes('KMRL')) return BRAND_LOGOS.kochimetro;
  if (upper.includes('IRCTC') || upper.includes('RAIL') || upper.includes('TRAIN')) return BRAND_LOGOS.irctc;
  if (upper.includes('BUS') || upper.includes('REDBUS') || upper.includes('COACH')) return BRAND_LOGOS.redbus;
  if (upper.includes('SWIGGY') || upper.includes('FOOD') || upper.includes('KITCHEN')) return BRAND_LOGOS.swiggy;
  if (upper.includes('HOTEL') || upper.includes('STAY') || upper.includes('TAJ')) return BRAND_LOGOS.taj;
  if (upper.includes('LULU')) return BRAND_LOGOS.lulu;
  if (upper.includes('COCHIN') || upper.includes('CIAL')) return BRAND_LOGOS.cial;
  if (upper.includes('INFOPARK')) return BRAND_LOGOS.infopark;
  return BRAND_LOGOS.ondc;
}

export const AI_MUSE_AVATAR = require('../../assets/images/ai-muse-wave.png') as ImageSourcePropType;
export const AI_MUSE_BODY = require('../../assets/images/ai-muse-body.png') as ImageSourcePropType;
export const AI_MUSE_HAND = require('../../assets/images/ai-muse-hand.png') as ImageSourcePropType;

/**
 * Isolated transparent studio grocery assets for InstamartScreen (zero box backgrounds).
 */
export const INSTAMART_ASSETS = {
  heroBag: require('../../assets/instamart/hero-bag.png') as ImageSourcePropType,
  catVeg: require('../../assets/instamart/cat-veg.png') as ImageSourcePropType,
  catFish: require('../../assets/instamart/cat-fish.png') as ImageSourcePropType,
  catMeat: require('../../assets/instamart/cat-meat.png') as ImageSourcePropType,
  catSale: require('../../assets/instamart/cat-sale.png') as ImageSourcePropType,
  catDairy: require('../../assets/instamart/cat-dairy.png') as ImageSourcePropType,
  catFruits: require('../../assets/instamart/cat-fruits.png') as ImageSourcePropType,
  prodAvocado: require('../../assets/instamart/prod-avocado.png') as ImageSourcePropType,
  prodMango: require('../../assets/instamart/prod-mango.png') as ImageSourcePropType,
  prodMilk: require('../../assets/instamart/prod-milk.png') as ImageSourcePropType,
  prodCheese: require('../../assets/instamart/prod-cheese.png') as ImageSourcePropType,
  prodLettuce: require('../../assets/instamart/prod-lettuce.png') as ImageSourcePropType,
  prodEggs: require('../../assets/instamart/prod-eggs.png') as ImageSourcePropType,
  prodHoney: require('../../assets/instamart/prod-honey.png') as ImageSourcePropType,
  prodChips: require('../../assets/instamart/prod-chips.png') as ImageSourcePropType,
  prodPumpkin: require('../../assets/instamart/prod-pumpkin.png') as ImageSourcePropType,
} as const;

export const FOOD_PLATE_ASSETS = {
  noodles: require('../../assets/images/plate-noodles.png') as ImageSourcePropType,
  shawarma: require('../../assets/images/plate-shawarma.png') as ImageSourcePropType,
  icecream: require('../../assets/images/plate-icecream.png') as ImageSourcePropType,
  biryani: require('../../assets/images/plate-biryani.png') as ImageSourcePropType,
  dosa: require('../../assets/images/plate-dosa.png') as ImageSourcePropType,
} as const;

export type EditorialPosterTemplate =
  | 'grocery_pink'
  | 'sutra_one'
  | 'insanely_good'
  | 'minis_mint'
  | 'food_cream'
  | 'dark_deals'
  | 'rides_lavender';

export interface SectionAdBanner {
  id: string;
  label: string;
  targetCode: string;
  targetRoute?: '/(tabs)/profile' | '/(tabs)/offers';
  template: EditorialPosterTemplate;
  brandSub?: string;
  headlinePrimary?: string;
  headlineSecondary?: string;
  subtitlePrefix?: string;
  subtitleHighlight?: string;
  subtitleSuffix?: string;
  tone?: 'espresso' | 'velvet' | 'lavender' | 'sky';
  cutouts?: ImageSourcePropType[];
  partnerLogos?: ImageSourcePropType[];
}

/**
 * Clean editorial graphic posters modeled on flat typography + real isolated cutouts
 * (zero drop shadows, zero AI-generated stock banners, zero overlaid CTA buttons).
 */
export const SECTION_AD_BANNERS: Record<
  'shopping' | 'food' | 'entertainment' | 'mobility',
  SectionAdBanner[]
> = {
  shopping: [
    {
      id: 'poster-instamart-grocery',
      label: 'Sutra Instamart — Grocery delivery in 8 minutes',
      targetCode: 'shopping',
      template: 'grocery_pink',
      brandSub: 'instamart',
      headlinePrimary: 'GROCERY',
      subtitlePrefix: 'delivery in ',
      subtitleHighlight: '8 minutes.',
      cutouts: [
        INSTAMART_ASSETS.heroBag,
        INSTAMART_ASSETS.catVeg,
        INSTAMART_ASSETS.prodAvocado,
        INSTAMART_ASSETS.catFruits,
        INSTAMART_ASSETS.prodMango,
      ],
    },
    {
      id: 'poster-shopping-one',
      label: 'Sutra One — One membership. Unlimited convenience.',
      targetCode: 'shopping',
      targetRoute: '/(tabs)/profile',
      template: 'sutra_one',
      headlinePrimary: 'One membership.',
      headlineSecondary: 'Unlimited convenience.',
    },
    {
      id: 'poster-insanely-good',
      label: 'Insanely Good by Sutra — For Insanely Good groceries',
      targetCode: 'shopping',
      template: 'insanely_good',
      headlinePrimary: 'insanely',
      headlineSecondary: 'good',
      subtitlePrefix: 'for Insanely Good groceries!',
      cutouts: [
        INSTAMART_ASSETS.heroBag,
        INSTAMART_ASSETS.prodMilk,
        INSTAMART_ASSETS.catFruits,
      ],
    },
    {
      id: 'poster-minis-fresh',
      label: 'Minis on Sutra — Explore homegrown and farm-fresh picks',
      targetCode: 'shopping',
      template: 'minis_mint',
      headlinePrimary: 'minis',
      brandSub: 'ON SUTRA',
      subtitlePrefix: 'Explore homegrown & farm-fresh picks',
      cutouts: [
        INSTAMART_ASSETS.prodHoney,
        INSTAMART_ASSETS.prodAvocado,
        INSTAMART_ASSETS.prodChips,
      ],
    },
  ],
  food: [
    {
      id: 'poster-food-delivery',
      label: 'Sutra Food Delivery — From 3,000+ local kitchens',
      targetCode: 'food',
      template: 'food_cream',
      headlinePrimary: 'FOOD',
      headlineSecondary: 'DELIVERY',
      subtitlePrefix: 'from ',
      subtitleHighlight: '3,000+',
      subtitleSuffix: ' local kitchens.',
      cutouts: [
        FOOD_PLATE_ASSETS.shawarma,
        FOOD_PLATE_ASSETS.noodles,
        FOOD_PLATE_ASSETS.biryani,
        FOOD_PLATE_ASSETS.dosa,
        FOOD_PLATE_ASSETS.icecream,
      ],
    },
    {
      id: 'poster-food-dineout',
      label: 'Sutra Dineout Deals — With flat discounts',
      targetCode: 'food',
      targetRoute: '/(tabs)/offers',
      template: 'dark_deals',
      tone: 'espresso',
      brandSub: 'dineout',
      headlinePrimary: 'DINEOUT DEALS',
      subtitlePrefix: 'with flat discounts',
      cutouts: [
        FOOD_PLATE_ASSETS.dosa,
        FOOD_PLATE_ASSETS.biryani,
        FOOD_PLATE_ASSETS.icecream,
      ],
    },
    {
      id: 'poster-food-one',
      label: 'Sutra One — One membership. Unlimited convenience.',
      targetCode: 'food',
      targetRoute: '/(tabs)/profile',
      template: 'sutra_one',
      headlinePrimary: 'One membership.',
      headlineSecondary: 'Unlimited convenience.',
    },
  ],
  entertainment: [
    {
      id: 'poster-movies-deals',
      label: 'Sutra Scenes — Cinema Deals with IMAX 3D and flat ₹150 off',
      targetCode: 'entertainment',
      template: 'dark_deals',
      tone: 'velvet',
      brandSub: 'scenes',
      headlinePrimary: 'CINEMA DEALS',
      subtitlePrefix: 'IMAX 3D & flat ₹150 off',
      cutouts: [CATEGORY_3D_ICONS['entertainment']!],
      partnerLogos: [BRAND_LOGOS.pvr, BRAND_LOGOS.cinepolis],
    },
    {
      id: 'poster-movies-one',
      label: 'Sutra One — One membership. Unlimited convenience.',
      targetCode: 'entertainment',
      targetRoute: '/(tabs)/profile',
      template: 'sutra_one',
      headlinePrimary: 'One membership.',
      headlineSecondary: 'Unlimited convenience.',
    },
    {
      id: 'poster-movies-minis',
      label: 'Scenes on Sutra — Blockbusters, concerts and weekend shows',
      targetCode: 'entertainment',
      template: 'minis_mint',
      headlinePrimary: 'scenes',
      brandSub: 'ON SUTRA',
      subtitlePrefix: 'IMAX blockbusters & live shows',
      cutouts: [CATEGORY_3D_ICONS['entertainment']!],
      partnerLogos: [BRAND_LOGOS.bookmyshow, BRAND_LOGOS.cinepolis],
    },
  ],
  mobility: [
    {
      id: 'poster-rides-pickup',
      label: 'Pick Up & Drop — Zero surge rides and metro in 3 minutes',
      targetCode: 'mobility',
      template: 'rides_lavender',
      tone: 'lavender',
      brandSub: 'rides',
      headlinePrimary: 'PICK UP',
      headlineSecondary: '& DROP',
      subtitlePrefix: 'Zero surge • 3 min pickup',
      cutouts: [CATEGORY_3D_ICONS['mobility']!, CATEGORY_3D_ICONS['public_transit']!],
      partnerLogos: [BRAND_LOGOS.uber, BRAND_LOGOS.ola],
    },
    {
      id: 'poster-rides-travel',
      label: 'Fly & Coach — Direct flights and AC sleepers',
      targetCode: 'travel_flight',
      template: 'rides_lavender',
      tone: 'sky',
      brandSub: 'travel',
      headlinePrimary: 'FLY &',
      headlineSecondary: 'COACH',
      subtitlePrefix: 'Direct flights & AC sleepers',
      cutouts: [CATEGORY_3D_ICONS['travel_flight']!, CATEGORY_3D_ICONS['travel_bus']!],
      partnerLogos: [BRAND_LOGOS.indigo, BRAND_LOGOS.redbus],
    },
    {
      id: 'poster-rides-one',
      label: 'Sutra One — One membership. Unlimited convenience.',
      targetCode: 'mobility',
      targetRoute: '/(tabs)/profile',
      template: 'sutra_one',
      headlinePrimary: 'One membership.',
      headlineSecondary: 'Unlimited convenience.',
    },
  ],
};

export function getAirlineTailAsset(titleOrCode: string): ImageSourcePropType {
  const upper = titleOrCode.toUpperCase();
  if (upper.includes('EXPRESS') || upper.includes('IX-') || upper === 'IX') {
    return AIRLINE_TAIL_ICONS.IX;
  }
  if (upper.includes('INDIGO') || upper.includes('6E')) {
    return AIRLINE_TAIL_ICONS['6E'];
  }
  if (upper.includes('AIR INDIA') || upper.includes('AI-') || upper === 'AI') {
    return AIRLINE_TAIL_ICONS.AI;
  }
  if (upper.includes('AKASA') || upper.includes('QP')) {
    return AIRLINE_TAIL_ICONS.QP;
  }
  if (upper.includes('SPICEJET') || upper.includes('SG-') || upper === 'SG') {
    return AIRLINE_TAIL_ICONS.SG;
  }
  return AIRLINE_TAIL_ICONS['6E'];
}

export interface SwiggyPlateItem {
  id: string;
  name: string;
  query: string;
  image: ImageSourcePropType;
}

export const FOOD_CRAVINGS: SwiggyPlateItem[] = [
  {
    id: 'noodles',
    name: 'Noodles',
    query: 'Noodles',
    image: FOOD_PLATE_ASSETS.noodles,
  },
  {
    id: 'shawarma',
    name: 'Shawarma',
    query: 'Shawarma',
    image: FOOD_PLATE_ASSETS.shawarma,
  },
  {
    id: 'icecream',
    name: 'Ice Cream',
    query: 'Ice Cream',
    image: FOOD_PLATE_ASSETS.icecream,
  },
  {
    id: 'biryani',
    name: 'Biryani',
    query: 'Biryani',
    image: FOOD_PLATE_ASSETS.biryani,
  },
  {
    id: 'dosa',
    name: 'Dosa',
    query: 'Dosa',
    image: FOOD_PLATE_ASSETS.dosa,
  },
];

export const MAP_PREVIEW_IMAGE =
  'https://images.unsplash.com/photo-1524661135-423995f22d0b?auto=format&fit=crop&w=1000&q=80';

export interface RestaurantCardItem {
  id: string;
  name: string;
  cuisines: string;
  rating: string;
  ratingCount: string;
  eta: string;
  distance: string;
  priceForTwo: string;
  offer: string;
  pureVeg?: boolean;
  signatureDish: string;
  signaturePriceMinor: number;
  image: string;
  mode: 'DEMO' | 'SANDBOX';
}

export const FEATURED_KITCHENS: RestaurantCardItem[] = [
  {
    id: 'paragon-kitchen',
    name: 'Malabar Spice Kitchen',
    cuisines: 'Malabar Biryani, Kerala, Seafood',
    rating: '4.6',
    ratingCount: '2.4K+',
    eta: '25-30 mins',
    distance: '2.1 km',
    priceForTwo: '₹450 for two',
    offer: '₹120 OFF ABOVE ₹299',
    signatureDish: 'Malabar Chicken Dum Biryani',
    signaturePriceMinor: 28000,
    image: 'https://images.unsplash.com/photo-1633945274405-b6c8069047b0?auto=format&fit=crop&w=700&q=80',
    mode: 'DEMO',
  },
  {
    id: 'dosa-house',
    name: 'Ghee Roast & Filter Co.',
    cuisines: 'South Indian, Dosa, Filter Coffee',
    rating: '4.5',
    ratingCount: '1.8K+',
    eta: '18-22 mins',
    distance: '1.4 km',
    priceForTwo: '₹280 for two',
    offer: 'FREE DELIVERY',
    pureVeg: true,
    signatureDish: 'Ghee Podi Masala Dosa',
    signaturePriceMinor: 14500,
    image: 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=700&q=80',
    mode: 'DEMO',
  },
  {
    id: 'tandoor-club',
    name: 'Royal Tandoor & Curry',
    cuisines: 'North Indian, Kebabs, Naan',
    rating: '4.4',
    ratingCount: '980+',
    eta: '30-35 mins',
    distance: '3.2 km',
    priceForTwo: '₹550 for two',
    offer: '40% OFF UPTO ₹100',
    signatureDish: 'Charcoal Butter Chicken Bowl',
    signaturePriceMinor: 31000,
    image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=700&q=80',
    mode: 'DEMO',
  },
  {
    id: 'urban-burger',
    name: 'Smash & Craft Burgers',
    cuisines: 'Burgers, Loaded Fries, Shakes',
    rating: '4.3',
    ratingCount: '1.2K+',
    eta: '20-25 mins',
    distance: '1.9 km',
    priceForTwo: '₹400 for two',
    offer: 'ITEMS AT ₹149',
    signatureDish: 'Double Truffle Smash Burger',
    signaturePriceMinor: 24900,
    image: 'https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=700&q=80',
    mode: 'DEMO',
  },
];

export interface MovieCatalogItem {
  id: string;
  title: string;
  industry: 'Malayalam' | 'Hollywood';
  releaseLabel: string;
  language: string;
  certification: string;
  duration: string;
  genre: string;
  rating: string;
  votes: string;
  formats: string[];
  tag: string;
  poster: string;
  backdropAccent: string;
  basePriceMinor: number;
  kind: 'MOVIE' | 'LIVE_EVENT';
  cinemas: Array<{
    id: string;
    name: string;
    distance: string;
    amenities: string[];
    slots: Array<{
      time: string;
      format: string;
      status: 'AVAILABLE' | 'FILLING_FAST' | 'ALMOST_FULL';
      priceMinor: number;
    }>;
  }>;
}

export const FEATURED_MOVIES: MovieCatalogItem[] = [
  {
    id: 'avengers-doomsday',
    title: 'Avengers: Doomsday',
    industry: 'Hollywood',
    releaseLabel: 'Dec 18, 2026',
    language: 'English • Hindi • Malayalam',
    certification: 'UA 13+',
    duration: '2h 54m',
    genre: 'Superhero • Sci-Fi',
    rating: '9.3',
    votes: '142K',
    formats: ['IMAX 3D', '4K ATMOS', '2D'],
    tag: 'TRENDING #1',
    poster: 'https://m.media-amazon.com/images/M/MV5BZmE1ODE1ZTUtNzc4OS00NmFhLTlkMTYtOGE5OThhNTczOGIyXkEyXkFqcGc@._V1_UX600_.jpg',
    backdropAccent: '#065F46',
    basePriceMinor: 34000,
    kind: 'MOVIE',
    cinemas: [
      {
        id: 'pvr-lulu-avengers',
        name: 'PVR: IMAX LuLu Mall',
        distance: '3.4 km',
        amenities: ['M-Ticket', 'F&B', 'IMAX Laser'],
        slots: [
          { time: '04:00 PM', format: 'IMAX 3D', status: 'FILLING_FAST', priceMinor: 49000 },
          { time: '07:30 PM', format: 'IMAX 3D', status: 'ALMOST_FULL', priceMinor: 54000 },
          { time: '10:45 PM', format: '4K ATMOS', status: 'AVAILABLE', priceMinor: 34000 },
        ],
      },
      {
        id: 'cinepolis-cs-avengers',
        name: 'Cinepolis: Centre Square',
        distance: '1.8 km',
        amenities: ['M-Ticket', 'Dolby Atmos'],
        slots: [
          { time: '05:15 PM', format: '4K ATMOS', status: 'AVAILABLE', priceMinor: 31000 },
          { time: '08:40 PM', format: '3D', status: 'FILLING_FAST', priceMinor: 29000 },
        ],
      },
    ],
  },
  {
    id: 'mayan-chapter-1',
    title: 'Mayan: Chapter 1',
    industry: 'Malayalam',
    releaseLabel: 'Dec 3, 2026',
    language: 'Malayalam',
    certification: 'UA 16+',
    duration: '2h 26m',
    genre: 'Supernatural • Thriller',
    rating: '8.9',
    votes: '54.2K',
    formats: ['4K ATMOS', '2D'],
    tag: 'MALAYALAM HIT',
    poster: 'https://m.media-amazon.com/images/M/MV5BOTMzYWU1ZGYtZjVkMy00MTMzLWFlMTQtM2E2YzQ5MGY0MzY1XkEyXkFqcGc@._V1_UX600_.jpg',
    backdropAccent: '#991B1B',
    basePriceMinor: 24000,
    kind: 'MOVIE',
    cinemas: [
      {
        id: 'vanitha-vineetha-mayan',
        name: 'Vanitha Vineetha 4K Laser',
        distance: '2.6 km',
        amenities: ['M-Ticket', 'Dolby Atmos', 'Parking'],
        slots: [
          { time: '03:30 PM', format: '4K ATMOS', status: 'AVAILABLE', priceMinor: 24000 },
          { time: '06:45 PM', format: '4K ATMOS', status: 'FILLING_FAST', priceMinor: 26000 },
          { time: '10:00 PM', format: '4K ATMOS', status: 'ALMOST_FULL', priceMinor: 26000 },
        ],
      },
      {
        id: 'pvr-forum-mayan',
        name: 'PVR: Luxe Forum Mall',
        distance: '4.1 km',
        amenities: ['M-Ticket', 'Recliner', 'F&B'],
        slots: [
          { time: '05:00 PM', format: '4K ATMOS', status: 'AVAILABLE', priceMinor: 31000 },
          { time: '08:30 PM', format: '2D', status: 'FILLING_FAST', priceMinor: 27000 },
        ],
      },
    ],
  },
  {
    id: 'dune-part-three',
    title: 'Dune: Part Three',
    industry: 'Hollywood',
    releaseLabel: 'Dec 18, 2026',
    language: 'English • Hindi',
    certification: 'UA 13+',
    duration: '2h 49m',
    genre: 'Epic Sci-Fi • Drama',
    rating: '9.4',
    votes: '118K',
    formats: ['IMAX 2D', '4K ATMOS'],
    tag: 'DUNESDAY IMAX',
    poster: 'https://m.media-amazon.com/images/M/MV5BNDhiOTAwMjktZDc0ZS00MzVmLWFkNzktOGEzZTdlNzcyNDAxXkEyXkFqcGc@._V1_UX600_.jpg',
    backdropAccent: '#9A3412',
    basePriceMinor: 36000,
    kind: 'MOVIE',
    cinemas: [
      {
        id: 'pvr-lulu-dune',
        name: 'PVR: IMAX LuLu Mall',
        distance: '3.4 km',
        amenities: ['M-Ticket', 'IMAX 12-Ch', 'Recliner'],
        slots: [
          { time: '01:00 PM', format: 'IMAX 2D', status: 'AVAILABLE', priceMinor: 42000 },
          { time: '04:30 PM', format: 'IMAX 2D', status: 'ALMOST_FULL', priceMinor: 48000 },
          { time: '09:15 PM', format: '4K ATMOS', status: 'FILLING_FAST', priceMinor: 36000 },
        ],
      },
    ],
  },
  {
    id: 'athimanoharam',
    title: 'Athimanoharam',
    industry: 'Malayalam',
    releaseLabel: 'Dec 24, 2026',
    language: 'Malayalam',
    certification: 'U',
    duration: '2h 32m',
    genre: 'Family • Police Drama',
    rating: '9.1',
    votes: '82.6K',
    formats: ['4K ATMOS', '2D'],
    tag: 'XMAS RELEASE',
    poster: 'https://m.media-amazon.com/images/M/MV5BYTQ2ZmY3MjEtMmE2OC00MWI5LTgxYWUtNWRjYjRlYmMwMTcxXkEyXkFqcGc@._V1_UX600_.jpg',
    backdropAccent: '#B81D6B',
    basePriceMinor: 25000,
    kind: 'MOVIE',
    cinemas: [
      {
        id: 'shenoys-athi',
        name: 'Shenoys: MG Road 4K',
        distance: '1.1 km',
        amenities: ['M-Ticket', 'Dolby Atmos', 'Cafeteria'],
        slots: [
          { time: '03:15 PM', format: '4K ATMOS', status: 'AVAILABLE', priceMinor: 25000 },
          { time: '06:30 PM', format: '4K ATMOS', status: 'FILLING_FAST', priceMinor: 28000 },
          { time: '09:45 PM', format: '2D', status: 'AVAILABLE', priceMinor: 23000 },
        ],
      },
      {
        id: 'pvr-lulu-athi',
        name: 'PVR: LuLu Mall Kochi',
        distance: '3.4 km',
        amenities: ['M-Ticket', 'F&B', 'Recliner'],
        slots: [
          { time: '04:45 PM', format: '4K ATMOS', status: 'FILLING_FAST', priceMinor: 31000 },
          { time: '08:00 PM', format: '4K ATMOS', status: 'ALMOST_FULL', priceMinor: 34000 },
        ],
      },
    ],
  },
  {
    id: 'jumanji-open-world',
    title: 'Jumanji: Open World',
    industry: 'Hollywood',
    releaseLabel: 'Dec 25, 2026',
    language: 'English • Hindi • Tamil',
    certification: 'UA 7+',
    duration: '2h 14m',
    genre: 'Action • Adventure',
    rating: '8.5',
    votes: '46.9K',
    formats: ['IMAX 3D', '4K ATMOS', '3D'],
    tag: 'HOLIDAY PICK',
    poster: 'https://m.media-amazon.com/images/M/MV5BMTkxNTFlMzktMmE4MS00MzE1LWIzYTEtYTY1OWVjZDRiZDdkXkEyXkFqcGc@._V1_UX600_.jpg',
    backdropAccent: '#1D4ED8',
    basePriceMinor: 29000,
    kind: 'MOVIE',
    cinemas: [
      {
        id: 'pvr-forum-jumanji',
        name: 'PVR: Luxe Forum Mall',
        distance: '4.1 km',
        amenities: ['M-Ticket', 'Luxe Lounge', 'F&B'],
        slots: [
          { time: '02:50 PM', format: '3D', status: 'AVAILABLE', priceMinor: 29000 },
          { time: '06:15 PM', format: '4K ATMOS', status: 'FILLING_FAST', priceMinor: 33000 },
          { time: '09:30 PM', format: 'IMAX 3D', status: 'AVAILABLE', priceMinor: 42000 },
        ],
      },
    ],
  },
  {
    id: 'many-many-happy-returns',
    title: 'Many Many Happy Returns',
    industry: 'Malayalam',
    releaseLabel: 'Dec 4, 2026',
    language: 'Malayalam',
    certification: 'U',
    duration: '2h 08m',
    genre: 'Comedy • Feel-Good',
    rating: '8.4',
    votes: '19.5K',
    formats: ['2D', '4K ATMOS'],
    tag: 'FAMILY HIT',
    poster: 'https://m.media-amazon.com/images/M/MV5BYTVjZTlmYjctMjI2MC00NzdmLTk5YjItYjRlOTllZTY5NGI3XkEyXkFqcGc@._V1_UX600_.jpg',
    backdropAccent: '#7C3AED',
    basePriceMinor: 22000,
    kind: 'MOVIE',
    cinemas: [
      {
        id: 'cinepolis-mmhr',
        name: 'Cinepolis: Centre Square',
        distance: '1.8 km',
        amenities: ['M-Ticket', 'Dolby 7.1'],
        slots: [
          { time: '04:10 PM', format: '2D', status: 'AVAILABLE', priceMinor: 22000 },
          { time: '07:20 PM', format: '4K ATMOS', status: 'FILLING_FAST', priceMinor: 25000 },
        ],
      },
    ],
  },
];

export const HOTEL_HERO_IMAGES = [
  'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=800&q=80',
];
