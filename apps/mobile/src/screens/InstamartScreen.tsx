import React, { useMemo, useRef, useState } from 'react';
import {
  Image,
  type ImageSourcePropType,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { formatInrFromMinor, radii } from '@sutra/design-system';
import { INSTAMART_ASSETS } from '../lib/media';
import { useSessionStore } from '../store/session.store';
import { BookingSuccessModal, type TicketPassPayload } from '../components/BookingSuccessModal';
import {
  SutraCashfreeCheckoutModal,
  type CashfreeCheckoutOrderRequest,
} from '../components/SutraCashfreeCheckoutModal';
import { mobileApiRequest } from '../lib/api';
import { triggerImpactHaptic, triggerSelectionHaptic } from '../lib/haptics';
import { useResponsive } from '../lib/responsive';

type GroceryCategory = 'All' | 'Vegetable' | 'Fruits' | 'Dairy' | 'Meat' | 'Fish' | 'Snack';
type SubView = 'HOME' | 'CATEGORIES' | 'ALL_ITEMS';

interface GroceryProduct {
  id: string;
  name: string;
  category: Exclude<GroceryCategory, 'All'>;
  freshTag: string;
  eta: string;
  weight: string;
  unitLabel: string;
  priceMinor: number;
  mrpMinor: number;
  discountLabel?: string;
  image: ImageSourcePropType;
  listGroup: 'most' | 'recent' | 'veg';
}

const INSTAMART_GRADIENT = [
  '#042E1D',
  '#074E32',
  '#0D8D5C',
  '#23AD78',
  '#6CD2AA',
  '#B8EED8',
  '#E6FAF1',
  '#F8FAF9',
] as const;

const INSTAMART_GRAD_STOPS = [0, 0.14, 0.3, 0.48, 0.66, 0.81, 0.92, 1] as const;

const GROCERY_CATALOG: GroceryProduct[] = [
  {
    id: 'avocado',
    name: 'Tropical Avocado',
    category: 'Fruits',
    freshTag: 'Pesticide free',
    eta: '8 mins',
    weight: '220g',
    unitLabel: 'piece',
    priceMinor: 14900,
    mrpMinor: 18500,
    discountLabel: '20% off',
    image: INSTAMART_ASSETS.prodAvocado,
    listGroup: 'most',
  },
  {
    id: 'mango',
    name: 'Alphonso Mango',
    category: 'Fruits',
    freshTag: 'Organic',
    eta: '8 mins',
    weight: '500g',
    unitLabel: 'pack',
    priceMinor: 19900,
    mrpMinor: 24000,
    discountLabel: '17% off',
    image: INSTAMART_ASSETS.prodMango,
    listGroup: 'most',
  },
  {
    id: 'milk',
    name: 'Full Cream Milk',
    category: 'Dairy',
    freshTag: 'Farm fresh',
    eta: '8 mins',
    weight: '500ml',
    unitLabel: 'bottle',
    priceMinor: 6800,
    mrpMinor: 7500,
    image: INSTAMART_ASSETS.prodMilk,
    listGroup: 'recent',
  },
  {
    id: 'cheese',
    name: 'Cheddar Cheese',
    category: 'Dairy',
    freshTag: 'Artisan block',
    eta: '8 mins',
    weight: '200g',
    unitLabel: 'block',
    priceMinor: 21500,
    mrpMinor: 25000,
    discountLabel: '14% off',
    image: INSTAMART_ASSETS.prodCheese,
    listGroup: 'recent',
  },
  {
    id: 'lettuce',
    name: 'Crisp Lettuce Leaf',
    category: 'Vegetable',
    freshTag: 'Hydroponic',
    eta: '8 mins',
    weight: '150g',
    unitLabel: 'bunch',
    priceMinor: 7500,
    mrpMinor: 9500,
    discountLabel: '21% off',
    image: INSTAMART_ASSETS.prodLettuce,
    listGroup: 'veg',
  },
  {
    id: 'eggs',
    name: 'Farm Brown Eggs',
    category: 'Meat',
    freshTag: 'Free range',
    eta: '8 mins',
    weight: '6 pcs',
    unitLabel: 'pack',
    priceMinor: 8400,
    mrpMinor: 9800,
    image: INSTAMART_ASSETS.prodEggs,
    listGroup: 'most',
  },
  {
    id: 'honey',
    name: 'Malabar Ginger Honey',
    category: 'Snack',
    freshTag: 'Pure wildflower',
    eta: '8 mins',
    weight: '250g',
    unitLabel: 'jar',
    priceMinor: 26500,
    mrpMinor: 31000,
    discountLabel: '15% off',
    image: INSTAMART_ASSETS.prodHoney,
    listGroup: 'recent',
  },
  {
    id: 'chips',
    name: 'Spiced Masala Chips',
    category: 'Snack',
    freshTag: 'Kettle cooked',
    eta: '8 mins',
    weight: '125g',
    unitLabel: 'pack',
    priceMinor: 5500,
    mrpMinor: 6500,
    image: INSTAMART_ASSETS.prodChips,
    listGroup: 'most',
  },
  {
    id: 'pumpkin',
    name: 'Ripe Farm Pumpkin',
    category: 'Vegetable',
    freshTag: 'Pesticide free',
    eta: '8 mins',
    weight: '500g',
    unitLabel: 'cut',
    priceMinor: 6200,
    mrpMinor: 7800,
    discountLabel: '20% off',
    image: INSTAMART_ASSETS.prodPumpkin,
    listGroup: 'veg',
  },
];

const CATEGORY_TILES: Array<{
  key: Exclude<GroceryCategory, 'All'>;
  label: string;
  bg: string;
  border: string;
  image: ImageSourcePropType;
}> = [
  { key: 'Vegetable', label: 'Vegetable', bg: '#EDF9EE', border: '#D7F0DA', image: INSTAMART_ASSETS.catVeg },
  { key: 'Fish', label: 'Fish', bg: '#EEF8FD', border: '#D4ECF9', image: INSTAMART_ASSETS.catFish },
  { key: 'Meat', label: 'Meat', bg: '#FDF0F0', border: '#F8D8D8', image: INSTAMART_ASSETS.catMeat },
  { key: 'Snack', label: 'Snack', bg: '#F2F0FE', border: '#DFDAFB', image: INSTAMART_ASSETS.prodChips },
  { key: 'Dairy', label: 'Dairy', bg: '#FDF1F8', border: '#F7D7EA', image: INSTAMART_ASSETS.catDairy },
  { key: 'Fruits', label: 'Fruits', bg: '#FEF9EB', border: '#F8EAC4', image: INSTAMART_ASSETS.catFruits },
];

const PILL_CATEGORIES: Array<{
  key: GroceryCategory;
  label: string;
  image: ImageSourcePropType;
}> = [
  { key: 'All', label: 'All', image: INSTAMART_ASSETS.heroBag },
  { key: 'Vegetable', label: 'Vegetables', image: INSTAMART_ASSETS.catVeg },
  { key: 'Fruits', label: 'Fruits', image: INSTAMART_ASSETS.catFruits },
  { key: 'Dairy', label: 'Dairy', image: INSTAMART_ASSETS.catDairy },
  { key: 'Meat', label: 'Meat & Eggs', image: INSTAMART_ASSETS.catMeat },
  { key: 'Snack', label: 'Snacks', image: INSTAMART_ASSETS.prodChips },
];

const YOUR_LISTS: Array<{
  id: 'most' | 'recent' | 'veg';
  title: string;
  count: string;
  bg: string;
  border: string;
  image: ImageSourcePropType;
}> = [
  { id: 'most', title: 'Most Ordered', count: '4 items', bg: '#F6F7F4', border: '#E7E9E2', image: INSTAMART_ASSETS.heroBag },
  { id: 'recent', title: 'Recent Orders', count: '3 items', bg: '#ECFBF3', border: '#D0F0DF', image: INSTAMART_ASSETS.catDairy },
  { id: 'veg', title: 'Vegetables', count: '2 items', bg: '#FDF8EB', border: '#F4E7C5', image: INSTAMART_ASSETS.catVeg },
];

const FREE_DELIVERY_MIN = 19900;

export function InstamartScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, gutter, rs, rf } = useResponsive();
  const { user, city } = useSessionStore();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const [subView, setSubView] = useState<SubView>('HOME');
  const [activeCat, setActiveCat] = useState<GroceryCategory>('All');
  const [activeList, setActiveList] = useState<'most' | 'recent' | 'veg' | null>(null);
  const [query, setQuery] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({ mango: 1, avocado: 1 });
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [confirmedTicket, setConfirmedTicket] = useState<TicketPassPayload | null>(null);
  const [pendingCheckout, setPendingCheckout] = useState<{
    order: CashfreeCheckoutOrderRequest;
    itemCount: number;
    deliveryMinor: number;
  } | null>(null);

  const firstName = user?.displayName ? user.displayName.split(' ')[0] : 'Friend';
  const productCardW = Math.floor((width - gutter * 2 - 10) / 2);
  const listCardW = Math.floor((width - gutter * 2 - 16) / 3);
  const catTile3W = Math.floor((width - gutter * 2 - 16) / 3);

  function addQty(id: string, delta: number) {
    triggerSelectionHaptic();
    setCart((prev) => {
      const next = Math.max(0, (prev[id] || 0) + delta);
      if (next === 0) {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      }
      return { ...prev, [id]: next };
    });
  }

  const cartEntries = useMemo(
    () =>
      GROCERY_CATALOG.filter((item) => (cart[item.id] || 0) > 0).map((item) => ({
        item,
        qty: cart[item.id] || 0,
      })),
    [cart],
  );

  const cartCount = cartEntries.reduce((sum, e) => sum + e.qty, 0);
  const cartSubtotalMinor = cartEntries.reduce((sum, e) => sum + e.item.priceMinor * e.qty, 0);
  const deliveryFeeMinor = cartSubtotalMinor >= FREE_DELIVERY_MIN || cartCount === 0 ? 0 : 1500;
  const cartGrandTotalMinor = cartSubtotalMinor + deliveryFeeMinor;

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GROCERY_CATALOG.filter((item) => {
      if (activeList && item.listGroup !== activeList) return false;
      if (activeCat !== 'All' && item.category !== activeCat) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.freshTag.toLowerCase().includes(q)
      );
    });
  }, [activeCat, activeList, query]);

  const upsellProducts = useMemo(
    () => GROCERY_CATALOG.filter((p) => !cart[p.id]).slice(0, 4),
    [cart],
  );

  function handleBack() {
    triggerSelectionHaptic();
    if (subView !== 'HOME') {
      setSubView('HOME');
      setActiveList(null);
      return;
    }
    router.back();
  }

  function handlePlaceOrder() {
    if (cartCount === 0) return;
    triggerImpactHaptic('medium');
    const entriesSnapshot = [...cartEntries];
    const countSnapshot = cartCount;
    const subtotalSnapshot = cartSubtotalMinor;
    const deliverySnapshot = deliveryFeeMinor;
    const grandTotalSnapshot = cartGrandTotalMinor;

    setCheckoutOpen(false);
    setPendingCheckout({
      itemCount: countSnapshot,
      deliveryMinor: deliverySnapshot,
      order: {
        title: `Sutra Instamart (${countSnapshot} item${countSnapshot > 1 ? 's' : ''})`,
        subtitle: `8 mins express delivery • ${city}`,
        providerName: 'Sutra Instamart Hub',
        accentColor: '#0D8D5C',
        previewAmountMinor: grandTotalSnapshot,
        currency: 'INR',
        fareLines: [
          { label: `Basket subtotal (${countSnapshot} items)`, amountMinor: subtotalSnapshot },
          { label: 'Express delivery fee', amountMinor: deliverySnapshot },
        ],
        createServerBooking: async () => {
          const currentUser = useSessionStore.getState().user;
          if (!currentUser) throw new Error('Sign in required to place your Instamart order.');
          const searchRes = await mobileApiRequest<{
            comparableQuotes?: Array<{ id: string; supportsHostedCheckout?: boolean }>;
            externalHandoffs?: Array<{ id: string; supportsHostedCheckout?: boolean }>;
            hostedCheckoutQuotes?: Array<{ id: string; supportsHostedCheckout?: boolean }>;
          }>('/searches', {
            method: 'POST',
            body: { categoryCode: 'shopping' },
          });
          const allShopQuotes = [
            ...(searchRes.hostedCheckoutQuotes || []),
            ...(searchRes.comparableQuotes || []),
            ...(searchRes.externalHandoffs || []),
          ];
          const quoteId = allShopQuotes.find((q) => q.supportsHostedCheckout !== false)?.id;
          if (!quoteId) throw new Error('Instamart store quote unavailable.');

          const booking = await mobileApiRequest<{
            booking: { id: string; clientReference: string; amountMinor: number; currency?: string };
          }>('/bookings', {
            method: 'POST',
            idempotencyKey: `im-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            body: {
              quoteId,
              contactName: currentUser.displayName,
              contactPhone: currentUser.phoneE164,
              deliveryAddress: `MG Road, ${city}`,
              cartItems: entriesSnapshot.map((e) => ({
                itemId: e.item.id,
                name: e.item.name,
                quantity: e.qty,
                unitPriceMinor: e.item.priceMinor,
              })),
            },
          });
          return {
            bookingId: booking.booking.id,
            clientReference: booking.booking.clientReference,
            amountMinor: booking.booking.amountMinor,
            currency: booking.booking.currency || 'INR',
          };
        },
      },
    });
  }

  function renderProductCard(item: GroceryProduct, cardWidth = productCardW) {
    const qty = cart[item.id] || 0;
    return (
      <View key={item.id} style={[styles.productCard, { width: cardWidth }]}>
        {item.discountLabel && (
          <View style={styles.discountBadge}>
            <Text style={styles.discountBadgeText}>{item.discountLabel}</Text>
          </View>
        )}

        {/* Pure Borderless Isolated Studio Product Cutout */}
        <View style={styles.productImgStage}>
          <Image source={item.image} style={styles.productImg} resizeMode="contain" />
        </View>

        <View style={styles.productMeta}>
          <Text style={[styles.productName, { fontSize: rf(13.5) }]} numberOfLines={1}>
            {item.name}
          </Text>
          <View style={styles.productTimeRow}>
            <Ionicons name="time-outline" size={11} color="#8A94A6" />
            <Text style={[styles.productSub, { fontSize: rf(10.5) }]} numberOfLines={1}>
              {item.eta} • {item.weight}
            </Text>
          </View>

          <View style={styles.productFooter}>
            <View>
              <Text style={[styles.productPrice, { fontSize: rf(14.5) }]}>
                {formatInrFromMinor(item.priceMinor)}
              </Text>
              {item.mrpMinor > item.priceMinor && (
                <Text style={styles.productMrp}>{formatInrFromMinor(item.mrpMinor)}</Text>
              )}
            </View>

            {qty === 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Add ${item.name} to cart`}
                onPress={() => addQty(item.id, 1)}
                style={({ pressed }) => [styles.circleAddBtn, pressed && { opacity: 0.82 }]}
              >
                <Ionicons name="add" size={18} color="#FFFFFF" />
              </Pressable>
            ) : (
              <View style={styles.inlineStepper}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Decrease ${item.name}`}
                  onPress={() => addQty(item.id, -1)}
                  style={styles.inlineStepTap}
                >
                  <Ionicons name="remove" size={13} color="#FFFFFF" />
                </Pressable>
                <Text style={styles.inlineStepVal}>{qty}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Increase ${item.name}`}
                  onPress={() => addQty(item.id, 1)}
                  style={styles.inlineStepTap}
                >
                  <Ionicons name="add" size={13} color="#FFFFFF" />
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar style={subView === 'HOME' ? 'light' : 'dark'} />

      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: cartCount > 0 ? 116 : 36 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {subView === 'HOME' ? (
          <>
            {/* 1. User's Exact Emerald Instamart Gradient Hero + Grocery Bag + Floating Search */}
            <LinearGradient
              colors={INSTAMART_GRADIENT}
              locations={INSTAMART_GRAD_STOPS}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={[
                styles.heroGrad,
                {
                  paddingTop: Math.max(insets.top, 10) + 6,
                  paddingHorizontal: gutter,
                },
              ]}
            >
              {/* Top Greeting + Address + White Cart Pill */}
              <View style={styles.topRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Go back"
                  onPress={handleBack}
                  style={styles.backCircleLight}
                >
                  <Ionicons name="chevron-back" size={20} color="#FFFFFF" />
                </Pressable>

                <View style={{ flex: 1, gap: 1 }}>
                  <Text style={[styles.greetingText, { fontSize: rf(13.5) }]} numberOfLines={1}>
                    Good Morning, {firstName}
                  </Text>
                  <View style={styles.addrLine}>
                    <Ionicons name="location-outline" size={11} color="rgba(255,255,255,0.88)" />
                    <Text style={[styles.addrText, { fontSize: rf(11) }]} numberOfLines={1}>
                      MG Road, {city}
                    </Text>
                    <Ionicons name="chevron-down" size={11} color="rgba(255,255,255,0.88)" />
                  </View>
                </View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Open cart with ${cartCount} items`}
                  onPress={() => {
                    triggerSelectionHaptic();
                    setCheckoutOpen(true);
                  }}
                  style={({ pressed }) => [styles.cartHeaderPill, pressed && { opacity: 0.88 }]}
                >
                  <Ionicons name="cart-outline" size={16} color="#0D5D3E" />
                  <Text style={styles.cartHeaderAmount}>
                    {cartCount > 0 ? formatInrFromMinor(cartSubtotalMinor) : 'Cart'}
                  </Text>
                  {cartCount > 0 && (
                    <View style={styles.orangeCountDot}>
                      <Text style={styles.orangeCountTxt}>{cartCount}</Text>
                    </View>
                  )}
                </Pressable>
              </View>

              {/* Hero Split: Editorial Headline + Shop Now Pill + Overflowing 3D Grocery Bag */}
              <View style={styles.heroSplit}>
                <View style={styles.heroLeftCol}>
                  <Text style={[styles.heroHeadline, { fontSize: rf(19.5), lineHeight: rf(25) }]}>
                    Fresh grocery delivered to your doorstep in 8 mins
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Shop fresh groceries now"
                    onPress={() => {
                      triggerSelectionHaptic();
                      setSubView('ALL_ITEMS');
                    }}
                    style={({ pressed }) => [styles.shopNowBtn, pressed && { opacity: 0.9 }]}
                  >
                    <Text style={[styles.shopNowText, { fontSize: rf(12) }]}>Shop Now</Text>
                  </Pressable>
                </View>

                <Image
                  source={INSTAMART_ASSETS.heroBag}
                  style={{ width: rs(136), height: rs(132) }}
                  resizeMode="contain"
                />
              </View>

              {/* Floating Clean White Search Pill */}
              <View style={styles.searchPill}>
                <Ionicons name="search-outline" size={18} color="#64748B" />
                <TextInput
                  accessibilityLabel="Search groceries"
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Search for apples, mangoes, milk..."
                  placeholderTextColor="#8A94A6"
                  style={[styles.searchInput, { fontSize: rf(13) }]}
                />
                {query.length > 0 ? (
                  <Pressable onPress={() => setQuery('')}>
                    <Ionicons name="close-circle" size={17} color="#94A3B8" />
                  </Pressable>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Voice search groceries"
                    onPress={() => {
                      triggerSelectionHaptic();
                      router.push({ pathname: '/(tabs)/ai', params: { voice: '1' } });
                    }}
                  >
                    <Ionicons name="mic-outline" size={18} color="#475569" />
                  </Pressable>
                )}
              </View>
            </LinearGradient>

            {/* Main Clean Off-White Grocery Canvas */}
            <View style={[styles.body, { paddingHorizontal: gutter }]}>
              {/* 2. Exact Reference Pastel Bento Grid (Row 1: Green Feature Banner + Meat | Row 2: Sales, Fish, Vegetable) */}
              <View style={styles.bentoSection}>
                <View style={styles.bentoRow1}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Browse all grocery categories"
                    onPress={() => {
                      triggerSelectionHaptic();
                      setSubView('CATEGORIES');
                    }}
                    style={({ pressed }) => [
                      styles.orderBannerCard,
                      pressed && styles.cardPressed,
                    ]}
                  >
                    <View style={styles.orderBannerLeft}>
                      <Text style={[styles.orderBannerTitle, { fontSize: rf(14), lineHeight: rf(18) }]}>
                        ORDER YOUR{'\n'}GROCERY ITEM{'\n'}WITH US!
                      </Text>
                    </View>
                    <View style={styles.orderBannerChevronBox}>
                      <Ionicons name="chevron-forward" size={16} color="#145236" />
                    </View>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Browse Meat"
                    onPress={() => {
                      triggerSelectionHaptic();
                      setActiveList(null);
                      setActiveCat('Meat');
                      setSubView('CATEGORIES');
                    }}
                    style={({ pressed }) => [
                      styles.bentoTile,
                      {
                        width: catTile3W,
                        backgroundColor: '#FDF0F0',
                        borderColor: '#F8D8D8',
                      },
                      pressed && styles.cardPressed,
                    ]}
                  >
                    <Text style={[styles.bentoTileLabel, { fontSize: rf(12.5) }]}>Meat</Text>
                    <Image
                      source={INSTAMART_ASSETS.catMeat}
                      style={styles.bentoCornerImg}
                      resizeMode="contain"
                    />
                  </Pressable>
                </View>

                <View style={styles.bentoRow2}>
                  {[
                    {
                      key: 'Sales',
                      label: 'Sales',
                      bg: '#FDF2EC',
                      border: '#F7DFD2',
                      img: INSTAMART_ASSETS.catSale,
                      action: () => {
                        setActiveCat('All');
                        setActiveList(null);
                        setSubView('CATEGORIES');
                      },
                    },
                    {
                      key: 'Fish',
                      label: 'Fish',
                      bg: '#EEF8FD',
                      border: '#D4ECF9',
                      img: INSTAMART_ASSETS.catFish,
                      action: () => {
                        setActiveList(null);
                        setActiveCat('Fish');
                        setSubView('CATEGORIES');
                      },
                    },
                    {
                      key: 'Vegetable',
                      label: 'Vegetable',
                      bg: '#EDF9EE',
                      border: '#D7F0DA',
                      img: INSTAMART_ASSETS.catVeg,
                      action: () => {
                        setActiveList(null);
                        setActiveCat('Vegetable');
                        setSubView('CATEGORIES');
                      },
                    },
                  ].map((tile) => (
                    <Pressable
                      key={tile.key}
                      accessibilityRole="button"
                      accessibilityLabel={`Open ${tile.label}`}
                      onPress={() => {
                        triggerSelectionHaptic();
                        tile.action();
                      }}
                      style={({ pressed }) => [
                        styles.bentoTile,
                        {
                          width: catTile3W,
                          backgroundColor: tile.bg,
                          borderColor: tile.border,
                        },
                        pressed && styles.cardPressed,
                      ]}
                    >
                      <Text style={[styles.bentoTileLabel, { fontSize: rf(12.5) }]}>
                        {tile.label}
                      </Text>
                      <Image source={tile.img} style={styles.bentoCornerImg} resizeMode="contain" />
                    </Pressable>
                  ))}
                </View>
              </View>

              {/* 3. Exact Image 2 "Your Lists" 3-Column Soft Pastel Mini Cards */}
              <View style={styles.sectionBlock}>
                <View style={styles.sectionHeader}>
                  <Text style={[styles.sectionTitle, { fontSize: rf(15.5) }]}>Your Lists</Text>
                  {activeList && (
                    <Pressable onPress={() => setActiveList(null)}>
                      <Text style={styles.clearLink}>Clear filter</Text>
                    </Pressable>
                  )}
                </View>

                <View style={styles.listsRow}>
                  {YOUR_LISTS.map((list) => {
                    const selected = activeList === list.id;
                    return (
                      <Pressable
                        key={list.id}
                        accessibilityRole="button"
                        accessibilityLabel={`Filter by ${list.title}`}
                        onPress={() => {
                          triggerSelectionHaptic();
                          setActiveCat('All');
                          setActiveList(selected ? null : list.id);
                        }}
                        style={({ pressed }) => [
                          styles.listCard,
                          {
                            width: listCardW,
                            backgroundColor: list.bg,
                            borderColor: selected ? '#0D8D5C' : list.border,
                          },
                          pressed && styles.cardPressed,
                        ]}
                      >
                        <Text style={[styles.listTitle, { fontSize: rf(11.5) }]} numberOfLines={1}>
                          {list.title}
                        </Text>
                        <Text style={styles.listCount}>{list.count}</Text>
                        <Image
                          source={list.image}
                          style={styles.listThumbImg}
                          resizeMode="contain"
                        />
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* 4. Exact Image 2 Category Filter Pills with Mini Cutouts */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginHorizontal: -gutter }}
                contentContainerStyle={[styles.pillRow, { paddingHorizontal: gutter }]}
              >
                {PILL_CATEGORIES.map((pill) => {
                  const active = activeCat === pill.key && !activeList;
                  return (
                    <Pressable
                      key={pill.key}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => {
                        triggerSelectionHaptic();
                        setActiveList(null);
                        setActiveCat(pill.key);
                      }}
                      style={[styles.catPill, active && styles.catPillActive]}
                    >
                      <Image source={pill.image} style={styles.catPillImg} resizeMode="contain" />
                      <Text style={[styles.catPillText, active && styles.catPillTextActive]}>
                        {pill.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {/* 5. Recommended 2-Column Clean White Product Cards */}
              <View style={styles.sectionBlock}>
                <View style={styles.sectionHeader}>
                  <Text style={[styles.sectionTitle, { fontSize: rf(15.5) }]}>
                    {activeList
                      ? YOUR_LISTS.find((l) => l.id === activeList)?.title
                      : activeCat === 'All'
                        ? 'Recommended'
                        : activeCat}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      triggerSelectionHaptic();
                      setSubView('ALL_ITEMS');
                    }}
                    style={styles.seeAllRow}
                  >
                    <Text style={styles.seeAllText}>See all</Text>
                    <Ionicons name="chevron-forward" size={13} color="#0D8D5C" />
                  </Pressable>
                </View>

                {filteredProducts.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <Text style={styles.emptyText}>No matching groceries found.</Text>
                    <Pressable
                      onPress={() => {
                        setQuery('');
                        setActiveCat('All');
                        setActiveList(null);
                      }}
                      style={styles.resetPill}
                    >
                      <Text style={styles.resetPillText}>Show all items</Text>
                    </Pressable>
                  </View>
                ) : (
                  <View style={styles.productsGrid}>
                    {filteredProducts.slice(0, 6).map((item) => renderProductCard(item))}
                  </View>
                )}
              </View>

              {/* 6. Exact Image 1 Bottom Horizontal Promo Cards */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginHorizontal: -gutter }}
                contentContainerStyle={[styles.promoRow, { paddingHorizontal: gutter }]}
              >
                <Pressable
                  onPress={() => {
                    triggerSelectionHaptic();
                    setSubView('ALL_ITEMS');
                  }}
                  style={[styles.promoStrip, { backgroundColor: '#B8A228' }]}
                >
                  <Text style={styles.promoStripTitle}>FREE DELIVERY ABOVE ₹199</Text>
                  <Text style={styles.promoStripSub}>8-minute doorstep express</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    triggerSelectionHaptic();
                    setSubView('CATEGORIES');
                  }}
                  style={[styles.promoStrip, { backgroundColor: '#6D2898' }]}
                >
                  <Text style={styles.promoStripTitle}>WEEKEND FRESH HARVEST</Text>
                  <Text style={styles.promoStripSub}>Up to 21% off daily picks</Text>
                </Pressable>
              </ScrollView>
            </View>
          </>
        ) : (
          /* CATEGORIES & ALL ITEMS SUB-VIEWS (Exact Image 1 Center & Right Screens!) */
          <View
            style={[
              styles.subPageRoot,
              { paddingTop: Math.max(insets.top, 10) + 6, paddingHorizontal: gutter },
            ]}
          >
            {/* Minimal Sub-View Header (< • Centered Title • Cart Badge) */}
            <View style={styles.subTopBar}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back to Instamart"
                onPress={handleBack}
                style={styles.subIconBtn}
              >
                <Ionicons name="chevron-back" size={20} color="#0F172A" />
              </Pressable>

              <Text style={[styles.subTopTitle, { fontSize: rf(16.5) }]}>
                {subView === 'CATEGORIES' ? 'Categories' : 'All Items'}
              </Text>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Open checkout with ${cartCount} items`}
                onPress={() => {
                  triggerSelectionHaptic();
                  setCheckoutOpen(true);
                }}
                style={styles.subIconBtn}
              >
                <Ionicons name="cart-outline" size={20} color="#0F172A" />
                {cartCount > 0 && (
                  <View style={styles.subCartBadge}>
                    <Text style={styles.orangeCountTxt}>{cartCount}</Text>
                  </View>
                )}
              </Pressable>
            </View>

            {/* Clean Search Input */}
            <View style={styles.subSearchPill}>
              <Ionicons name="search-outline" size={18} color="#64748B" />
              <TextInput
                accessibilityLabel="Search items"
                value={query}
                onChangeText={setQuery}
                placeholder="Search..."
                placeholderTextColor="#94A3B8"
                style={[styles.searchInput, { fontSize: rf(13) }]}
              />
              {query.length > 0 && (
                <Pressable onPress={() => setQuery('')}>
                  <Ionicons name="close-circle" size={16} color="#94A3B8" />
                </Pressable>
              )}
            </View>

            {subView === 'CATEGORIES' && (
              <>
                {/* Exact Image 1 Center SALE Discount Row */}
                <Pressable
                  onPress={() => {
                    triggerSelectionHaptic();
                    setActiveCat('All');
                    setSubView('ALL_ITEMS');
                  }}
                  style={styles.saleBannerRow}
                >
                  <Image source={INSTAMART_ASSETS.catSale} style={styles.saleBannerIcon} resizeMode="contain" />
                  <View style={{ flex: 1, gap: 1 }}>
                    <Text style={[styles.saleBannerTitle, { fontSize: rf(13.5) }]}>
                      Get 10% Discount on Each Item
                    </Text>
                    <Text style={[styles.saleBannerSub, { fontSize: rf(11.5) }]}>
                      Spend up to ₹499 for instant savings
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color="#64748B" />
                </Pressable>

                {/* Exact Image 1 Center 3x2 Pastel Category Bento Grid */}
                <View style={styles.catGrid3x2}>
                  {CATEGORY_TILES.map((tile) => {
                    const selected = activeCat === tile.key;
                    return (
                      <Pressable
                        key={tile.key}
                        accessibilityRole="button"
                        onPress={() => {
                          triggerSelectionHaptic();
                          setActiveCat(selected ? 'All' : tile.key);
                        }}
                        style={({ pressed }) => [
                          styles.bentoTile,
                          {
                            width: catTile3W,
                            backgroundColor: tile.bg,
                            borderColor: selected ? '#0D8D5C' : tile.border,
                            borderWidth: selected ? 1.5 : 1,
                          },
                          pressed && styles.cardPressed,
                        ]}
                      >
                        <Text style={[styles.bentoTileLabel, { fontSize: rf(12.5) }]}>
                          {tile.label}
                        </Text>
                        <Image
                          source={tile.image}
                          style={styles.bentoCornerImg}
                          resizeMode="contain"
                        />
                      </Pressable>
                    );
                  })}
                </View>
              </>
            )}

            {/* 2-Column Clean White Product Grid */}
            <View style={styles.productsGrid}>
              {(subView === 'ALL_ITEMS'
                ? GROCERY_CATALOG.filter((p) =>
                    query.trim()
                      ? p.name.toLowerCase().includes(query.trim().toLowerCase()) ||
                        p.category.toLowerCase().includes(query.trim().toLowerCase())
                      : true,
                  )
                : filteredProducts
              ).map((item) => renderProductCard(item))}
            </View>
          </View>
        )}
      </ScrollView>

      {/* Sticky Emerald Proceed-to-Checkout Bar */}
      {cartCount > 0 && (
        <View
          style={[
            styles.stickyDock,
            { paddingHorizontal: gutter, paddingBottom: Math.max(insets.bottom, 12) },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Proceed to checkout"
            onPress={() => {
              triggerImpactHaptic('light');
              setCheckoutOpen(true);
            }}
            style={({ pressed }) => [styles.proceedBar, pressed && { opacity: 0.92 }]}
          >
            <View>
              <Text style={[styles.proceedCount, { fontSize: rf(13.5) }]}>
                {cartCount} item{cartCount > 1 ? 's' : ''} • {formatInrFromMinor(cartSubtotalMinor)}
              </Text>
              <Text style={styles.proceedSub}>
                {deliveryFeeMinor === 0
                  ? 'Free 8-min delivery unlocked'
                  : `Add ${formatInrFromMinor(FREE_DELIVERY_MIN - cartSubtotalMinor)} for free delivery`}
              </Text>
            </View>
            <View style={styles.proceedRight}>
              <Text style={[styles.proceedCta, { fontSize: rf(13.5) }]}>Checkout</Text>
              <Ionicons name="chevron-forward" size={15} color="#FFFFFF" />
            </View>
          </Pressable>
        </View>
      )}

      {/* Exact Image 2 Full Checkout Sheet Modal */}
      <Modal
        visible={checkoutOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setCheckoutOpen(false)}
      >
        <View style={styles.checkoutRoot}>
          <View
            style={[
              styles.checkoutHeader,
              { paddingTop: Math.max(insets.top, 12) + 4, paddingHorizontal: gutter },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close checkout"
              onPress={() => setCheckoutOpen(false)}
              style={styles.subIconBtn}
            >
              <Ionicons name="chevron-back" size={20} color="#0F172A" />
            </Pressable>
            <Text style={[styles.checkoutTitle, { fontSize: rf(16.5) }]}>Checkout</Text>
            <View style={{ width: 36 }} />
          </View>

          {/* Exact Image 2 Full-Width Bright Emerald Delivery Banner */}
          <View style={styles.deliveryStrip}>
            <MaterialCommunityIcons name="truck-fast-outline" size={17} color="#FFFFFF" />
            <Text style={[styles.deliveryStripText, { fontSize: rf(12.5) }]}>
              Order will arrive in 8 mins • MG Road, {city}
            </Text>
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={[styles.checkoutScroll, { paddingHorizontal: gutter }]}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.orderHeaderRow}>
              <Text style={[styles.orderHeading, { fontSize: rf(14) }]}>Your order</Text>
              {cartCount > 0 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear cart"
                  onPress={() => {
                    triggerSelectionHaptic();
                    setCart({});
                  }}
                >
                  <Ionicons name="trash-outline" size={18} color="#EF4444" />
                </Pressable>
              )}
            </View>

            {cartEntries.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>Your basket is empty. Add fresh picks below.</Text>
              </View>
            ) : (
              <View style={styles.orderCard}>
                {cartEntries.map(({ item, qty }, idx) => (
                  <View
                    key={item.id}
                    style={[
                      styles.orderItemRow,
                      idx > 0 && { borderTopWidth: 1, borderTopColor: '#F1F4F8' },
                    ]}
                  >
                    <Image source={item.image} style={styles.orderThumbImg} resizeMode="contain" />
                    <View style={{ flex: 1, gap: 1 }}>
                      <Text style={styles.orderFreshTag}>{item.freshTag}</Text>
                      <Text style={[styles.orderItemName, { fontSize: rf(13.5) }]} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={styles.orderItemPrice}>
                        {formatInrFromMinor(item.priceMinor)}/{item.unitLabel}
                      </Text>
                    </View>
                    <View style={styles.checkoutStepper}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => addQty(item.id, -1)}
                        style={styles.chkStepBtn}
                      >
                        <Text style={styles.chkStepTxt}>−</Text>
                      </Pressable>
                      <Text style={styles.chkStepVal}>{qty}</Text>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => addQty(item.id, 1)}
                        style={styles.chkStepBtn}
                      >
                        <Text style={styles.chkStepTxt}>+</Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {/* Exact Image 2 "You can also buy" Horizontal Row */}
            {upsellProducts.length > 0 && (
              <View style={styles.sectionBlock}>
                <Text style={[styles.sectionTitle, { fontSize: rf(15) }]}>You can also buy</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{ marginHorizontal: -gutter }}
                  contentContainerStyle={[styles.upsellRow, { paddingHorizontal: gutter }]}
                >
                  {upsellProducts.map((p) => renderProductCard(p, Math.min(160, productCardW)))}
                </ScrollView>
              </View>
            )}

            {/* Clean Bill Summary */}
            {cartCount > 0 && (
              <View style={styles.billCard}>
                <View style={styles.billRow}>
                  <Text style={styles.billLabel}>Item total</Text>
                  <Text style={styles.billVal}>{formatInrFromMinor(cartSubtotalMinor)}</Text>
                </View>
                <View style={styles.billRow}>
                  <Text style={styles.billLabel}>8-min express delivery</Text>
                  <Text style={[styles.billVal, deliveryFeeMinor === 0 && { color: '#0D8D5C' }]}>
                    {deliveryFeeMinor === 0 ? 'FREE' : formatInrFromMinor(deliveryFeeMinor)}
                  </Text>
                </View>
                <View style={[styles.billRow, styles.billTotalRow]}>
                  <Text style={styles.billTotalLabel}>To pay</Text>
                  <Text style={styles.billTotalVal}>{formatInrFromMinor(cartGrandTotalMinor)}</Text>
                </View>
              </View>
            )}
          </ScrollView>

          {/* Exact Image 2 Full-Width Green Bottom CTA Bar */}
          <View
            style={[
              styles.checkoutFooter,
              { paddingHorizontal: gutter, paddingBottom: Math.max(insets.bottom, 16) },
            ]}
          >
            <Pressable
              disabled={cartCount === 0}
              accessibilityRole="button"
              accessibilityLabel="Proceed to place your order"
              onPress={handlePlaceOrder}
              style={({ pressed }) => [
                styles.placeOrderBtn,
                cartCount === 0 && { opacity: 0.45 },
                pressed && { opacity: 0.92 },
              ]}
            >
              <Text style={[styles.placeOrderTxt, { fontSize: rf(14) }]}>
                Proceed to place your order • {formatInrFromMinor(cartGrandTotalMinor)}
              </Text>
              <Ionicons name="chevron-forward" size={16} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>
      </Modal>

      <SutraCashfreeCheckoutModal
        visible={Boolean(pendingCheckout)}
        order={pendingCheckout?.order ?? null}
        onClose={() => setPendingCheckout(null)}
        onSuccess={(verified) => {
          const meta = pendingCheckout;
          setPendingCheckout(null);
          setCart({});
          if (!meta) return;
          setConfirmedTicket({
            kind: 'INSTAMART',
            mode: 'SANDBOX',
            headline: 'Instamart Basket Confirmed!',
            subheadline: `${meta.itemCount} fresh item${meta.itemCount > 1 ? 's' : ''} packed from ${city} dark store`,
            referenceCode: verified.pnrOrVoucherCode || verified.clientReference,
            primaryBadge: '8 MINS EXPRESS',
            amountMinor: verified.amountMinor,
            currency: verified.currency,
            fields: [
              { label: 'Delivery ETA', value: '8 mins express' },
              { label: 'Items', value: `${meta.itemCount} fresh picks` },
              {
                label: 'Delivery Fee',
                value: meta.deliveryMinor === 0 ? 'FREE' : formatInrFromMinor(meta.deliveryMinor),
              },
              {
                label: 'Payment Ref',
                value: verified.gatewayPaymentRef || verified.gatewayOrderRef,
              },
            ],
            footerNote: 'Verified via Cashfree PG • Saved in your Sutra Passbook.',
          });
        }}
      />

      <BookingSuccessModal
        visible={Boolean(confirmedTicket)}
        ticket={confirmedTicket}
        onClose={() => setConfirmedTicket(null)}
        onViewBookings={() => router.push('/(tabs)/bookings')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F8FAF9' },
  scroll: { flex: 1 },

  heroGrad: {
    paddingBottom: 14,
    gap: 12,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backCircleLight: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  greetingText: {
    color: '#FFFFFF',
    fontFamily: 'Manrope_700Bold',
    letterSpacing: -0.2,
  },
  addrLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  addrText: {
    color: 'rgba(255, 255, 255, 0.88)',
    fontFamily: 'Manrope_500Medium',
    flexShrink: 1,
  },
  cartHeaderPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
    position: 'relative',
  },
  cartHeaderAmount: {
    color: '#0F172A',
    fontSize: 12,
    fontFamily: 'Manrope_800ExtraBold',
    fontVariant: ['tabular-nums'],
  },
  orangeCountDot: {
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: '#F97316',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  orangeCountTxt: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontFamily: 'Manrope_800ExtraBold',
  },

  heroSplit: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 2,
  },
  heroLeftCol: {
    flex: 1,
    gap: 10,
    alignItems: 'flex-start',
  },
  heroHeadline: {
    color: '#FFFFFF',
    fontFamily: 'Manrope_700Bold',
    letterSpacing: -0.35,
  },
  shopNowBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: radii.pill,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  shopNowText: {
    color: '#0D5D3E',
    fontFamily: 'Manrope_800ExtraBold',
  },

  searchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.08)',
    paddingHorizontal: 13,
    height: 44,
  },
  searchInput: {
    flex: 1,
    fontFamily: 'Manrope_500Medium',
    color: '#0F172A',
    paddingVertical: 0,
  },

  body: {
    paddingTop: 6,
    gap: 18,
  },

  // Exact Image 1 Pastel Bento Grid
  bentoSection: {
    gap: 8,
  },
  bentoRow1: {
    flexDirection: 'row',
    gap: 8,
  },
  orderBannerCard: {
    flex: 1,
    backgroundColor: '#145236',
    borderRadius: 16,
    padding: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    minHeight: 88,
  },
  orderBannerLeft: {
    flex: 1,
    justifyContent: 'center',
  },
  orderBannerTitle: {
    color: '#FFFFFF',
    fontFamily: 'Manrope_800ExtraBold',
    letterSpacing: 0.2,
  },
  orderBannerChevronBox: {
    width: 34,
    height: '100%',
    minHeight: 66,
    borderRadius: 11,
    backgroundColor: '#F6F4EA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bentoRow2: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  bentoTile: {
    height: 88,
    borderRadius: 16,
    borderWidth: 1,
    paddingTop: 9,
    paddingLeft: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  bentoTileLabel: {
    color: '#0F172A',
    fontFamily: 'Manrope_700Bold',
    zIndex: 2,
  },
  bentoCornerImg: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 62,
    height: 58,
  },

  sectionBlock: { gap: 10 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    color: '#0F172A',
    fontFamily: 'Manrope_800ExtraBold',
    letterSpacing: -0.25,
  },
  clearLink: {
    color: '#0D8D5C',
    fontSize: 12,
    fontFamily: 'Manrope_700Bold',
  },
  seeAllRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
  },
  seeAllText: {
    color: '#0D8D5C',
    fontSize: 12,
    fontFamily: 'Manrope_700Bold',
  },

  // Exact Image 2 "Your Lists" 3-Column Mini Cards
  listsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  listCard: {
    borderRadius: 15,
    borderWidth: 1,
    padding: 9,
    gap: 2,
    alignItems: 'flex-start',
    overflow: 'hidden',
  },
  listTitle: {
    color: '#0F172A',
    fontFamily: 'Manrope_700Bold',
  },
  listCount: {
    color: '#64748B',
    fontSize: 10,
    fontFamily: 'Manrope_500Medium',
  },
  listThumbImg: {
    width: '100%',
    height: 52,
    marginTop: 5,
  },

  // Exact Image 2 Category Filter Pills with Mini Cutouts
  pillRow: { gap: 8 },
  catPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E9EF',
    borderRadius: radii.pill,
    paddingLeft: 8,
    paddingRight: 13,
    paddingVertical: 6,
  },
  catPillActive: {
    backgroundColor: '#E9F8F1',
    borderColor: '#0D8D5C',
  },
  catPillImg: {
    width: 24,
    height: 22,
  },
  catPillText: {
    color: '#334155',
    fontSize: 12,
    fontFamily: 'Manrope_700Bold',
  },
  catPillTextActive: {
    color: '#065F46',
  },

  // Exact Image 1 & 2 Pure White 2-Column Product Cards
  productsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  productCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#ECEFF3',
    padding: 11,
    gap: 6,
    position: 'relative',
  },
  discountBadge: {
    position: 'absolute',
    top: 9,
    left: 9,
    backgroundColor: '#0D5D3E',
    borderRadius: 99,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    zIndex: 2,
  },
  discountBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontFamily: 'Manrope_700Bold',
  },
  productImgStage: {
    height: 104,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 6,
  },
  productImg: {
    width: '86%',
    height: '92%',
  },
  productMeta: {
    gap: 3,
  },
  productName: {
    color: '#0F172A',
    fontFamily: 'Manrope_700Bold',
    letterSpacing: -0.15,
  },
  productTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  productSub: {
    color: '#8A94A6',
    fontFamily: 'Manrope_500Medium',
  },
  productFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 5,
  },
  productPrice: {
    color: '#0F172A',
    fontFamily: 'Manrope_800ExtraBold',
    fontVariant: ['tabular-nums'],
  },
  productMrp: {
    color: '#94A3B8',
    fontSize: 10,
    textDecorationLine: 'line-through',
    fontVariant: ['tabular-nums'],
  },
  circleAddBtn: {
    width: 31,
    height: 31,
    borderRadius: 16,
    backgroundColor: '#145236',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#145236',
    borderRadius: 99,
    paddingHorizontal: 4,
    height: 30,
    gap: 4,
  },
  inlineStepTap: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineStepVal: {
    color: '#FFFFFF',
    fontSize: 12,
    fontFamily: 'Manrope_800ExtraBold',
    minWidth: 14,
    textAlign: 'center',
  },

  // Exact Image 1 Bottom Promo Strips
  promoRow: { gap: 10 },
  promoStrip: {
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 13,
    minWidth: 228,
    gap: 2,
  },
  promoStripTitle: {
    color: '#FFFFFF',
    fontSize: 13,
    fontFamily: 'Manrope_800ExtraBold',
    letterSpacing: 0.3,
  },
  promoStripSub: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 11,
    fontFamily: 'Manrope_500Medium',
  },

  // Sub-Views (Categories & All Items)
  subPageRoot: {
    gap: 14,
  },
  subTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  subIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8ECF2',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  subTopTitle: {
    color: '#0F172A',
    fontFamily: 'Manrope_800ExtraBold',
    letterSpacing: -0.2,
  },
  subCartBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: '#F97316',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  subSearchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E8ECF2',
    paddingHorizontal: 13,
    height: 44,
  },
  saleBannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E8ECF2',
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  saleBannerIcon: {
    width: 34,
    height: 34,
  },
  saleBannerTitle: {
    color: '#0F172A',
    fontFamily: 'Manrope_700Bold',
  },
  saleBannerSub: {
    color: '#64748B',
    fontFamily: 'Manrope_500Medium',
  },
  catGrid3x2: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 8,
  },

  emptyBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#ECEFF3',
    padding: 20,
    alignItems: 'center',
    gap: 8,
  },
  emptyText: { color: '#64748B', fontSize: 13, fontFamily: 'Manrope_600SemiBold' },
  resetPill: {
    backgroundColor: '#145236',
    borderRadius: 99,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  resetPillText: { color: '#FFFFFF', fontSize: 12, fontFamily: 'Manrope_700Bold' },

  // Sticky Bottom Proceed Bar
  stickyDock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 8,
    backgroundColor: 'rgba(248, 250, 249, 0.96)',
    borderTopWidth: 1,
    borderTopColor: '#E7ECE9',
  },
  proceedBar: {
    backgroundColor: '#0D8D5C',
    borderRadius: 15,
    paddingHorizontal: 15,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  proceedCount: {
    color: '#FFFFFF',
    fontFamily: 'Manrope_800ExtraBold',
    fontVariant: ['tabular-nums'],
  },
  proceedSub: {
    color: 'rgba(255,255,255,0.86)',
    fontSize: 10.5,
    fontFamily: 'Manrope_600SemiBold',
  },
  proceedRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  proceedCta: {
    color: '#FFFFFF',
    fontFamily: 'Manrope_800ExtraBold',
  },

  // Exact Image 2 Checkout Sheet
  checkoutRoot: { flex: 1, backgroundColor: '#F8FAF9' },
  checkoutHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    backgroundColor: '#FFFFFF',
  },
  checkoutTitle: {
    color: '#0F172A',
    fontFamily: 'Manrope_800ExtraBold',
  },
  deliveryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#0D8D5C',
    paddingVertical: 9,
    paddingHorizontal: 14,
  },
  deliveryStripText: {
    color: '#FFFFFF',
    fontFamily: 'Manrope_700Bold',
  },
  checkoutScroll: {
    paddingTop: 14,
    paddingBottom: 24,
    gap: 16,
  },
  orderHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  orderHeading: {
    color: '#475569',
    fontFamily: 'Manrope_700Bold',
  },
  orderCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E8ECF2',
    paddingHorizontal: 13,
    overflow: 'hidden',
  },
  orderItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 12,
  },
  orderThumbImg: {
    width: 48,
    height: 48,
  },
  orderFreshTag: {
    color: '#0D8D5C',
    fontSize: 10,
    fontFamily: 'Manrope_700Bold',
  },
  orderItemName: {
    color: '#0F172A',
    fontFamily: 'Manrope_700Bold',
  },
  orderItemPrice: {
    color: '#64748B',
    fontSize: 11.5,
    fontFamily: 'Manrope_600SemiBold',
  },
  checkoutStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E9F8F1',
    borderWidth: 1,
    borderColor: '#BCEAD5',
    borderRadius: 10,
    paddingHorizontal: 4,
    height: 32,
    gap: 6,
  },
  chkStepBtn: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chkStepTxt: {
    color: '#065F46',
    fontSize: 16,
    fontFamily: 'Manrope_800ExtraBold',
  },
  chkStepVal: {
    color: '#0F172A',
    fontSize: 13,
    fontFamily: 'Manrope_800ExtraBold',
    minWidth: 14,
    textAlign: 'center',
  },
  upsellRow: { gap: 10 },
  billCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E8ECF2',
    padding: 13,
    gap: 7,
  },
  billRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  billLabel: { color: '#64748B', fontSize: 12.5, fontFamily: 'Manrope_600SemiBold' },
  billVal: { color: '#0F172A', fontSize: 12.5, fontFamily: 'Manrope_700Bold', fontVariant: ['tabular-nums'] },
  billTotalRow: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F4F8',
    marginTop: 2,
  },
  billTotalLabel: { color: '#0F172A', fontSize: 14, fontFamily: 'Manrope_800ExtraBold' },
  billTotalVal: { color: '#0F172A', fontSize: 15, fontFamily: 'Manrope_800ExtraBold', fontVariant: ['tabular-nums'] },

  checkoutFooter: {
    paddingTop: 10,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#ECEFF3',
  },
  placeOrderBtn: {
    backgroundColor: '#0D8D5C',
    borderRadius: 14,
    minHeight: 48,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  placeOrderTxt: {
    color: '#FFFFFF',
    fontFamily: 'Manrope_800ExtraBold',
  },

  cardPressed: { opacity: 0.9, transform: [{ scale: 0.975 }] },
});
