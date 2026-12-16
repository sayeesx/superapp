import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { createDefaultProviderAdapters } from '@sutra/provider-sdk';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding Sutra database...');

  const categories = [
    { code: 'mobility', name: 'Mobility', description: 'Autos, bikes, city cabs, airport transfers & compliant fare comparison', sortOrder: 1 },
    { code: 'travel_bus', name: 'Intercity Buses', description: 'AC sleepers, electric coaches & verified bus GDS sandbox bookings', sortOrder: 2 },
    { code: 'travel_hotel', name: 'Hotels & Stays', description: 'Curated Indian hotels & B2B sandbox instant confirmations', sortOrder: 3 },
    { code: 'travel_flight', name: 'Flights', description: 'Domestic airfares with transparent fee breakdowns', sortOrder: 4 },
    { code: 'travel_train', name: 'Trains', description: 'Authorised IRCTC handoff & rail route planning', sortOrder: 5 },
    { code: 'food', name: 'Food & Groceries', description: 'Restaurants, biryani, South Indian tiffin & quick commerce', sortOrder: 6 },
    { code: 'entertainment', name: 'Movies & Events', description: 'Cinemas, seat maps, concerts & local experiences', sortOrder: 7 },
    { code: 'public_transit', name: 'Metro & Transit', description: 'Kochi Metro & city transit QR tickets via ONDC transit demo', sortOrder: 8 },
    { code: 'shopping', name: 'Shopping & Deals', description: 'Curated fashion, electronics & everyday offers', sortOrder: 9 },
  ];

  for (const cat of categories) {
    await prisma.serviceCategory.upsert({
      where: { code: cat.code },
      update: { name: cat.name, description: cat.description, sortOrder: cat.sortOrder },
      create: cat,
    });
  }

  const adapters = createDefaultProviderAdapters();
  for (const adapter of adapters) {
    const d = adapter.descriptor;
    const provider = await prisma.provider.upsert({
      where: { code: d.code },
      update: {
        displayName: d.displayName,
        legalEntity: d.legalEntity,
        termsUrl: d.termsUrl,
        status: d.mode === 'UNAVAILABLE' ? 'DISABLED' : 'ACTIVE',
      },
      create: {
        code: d.code,
        displayName: d.displayName,
        legalEntity: d.legalEntity,
        termsUrl: d.termsUrl,
        status: d.mode === 'UNAVAILABLE' ? 'DISABLED' : 'ACTIVE',
      },
    });

    await prisma.providerIntegration.upsert({
      where: { providerId: provider.id },
      update: {
        mode: d.mode,
        capabilitiesJson: d.capabilities as unknown as object,
        regionCodes: d.regionCodes,
        healthStatus: d.mode === 'UNAVAILABLE' ? 'DOWN' : 'HEALTHY',
        lastHealthCheckAt: new Date(),
      },
      create: {
        providerId: provider.id,
        mode: d.mode,
        capabilitiesJson: d.capabilities as unknown as object,
        regionCodes: d.regionCodes,
        credentialSecretRef: d.mode === 'SANDBOX' ? `env://${d.code.toUpperCase()}_SANDBOX_KEY` : null,
        healthStatus: d.mode === 'UNAVAILABLE' ? 'DOWN' : 'HEALTHY',
        lastHealthCheckAt: new Date(),
      },
    });
  }

  // Seed default demo customer & admin operator (no passwords; OTP auth with sandbox test OTP)
  const customer = await prisma.user.upsert({
    where: { phoneE164: '+919876543210' },
    update: { displayName: 'Arjun Menon', role: 'CUSTOMER' },
    create: {
      phoneE164: '+919876543210',
      email: 'arjun.menon@example.in',
      displayName: 'Arjun Menon',
      role: 'CUSTOMER',
      preferredLocale: 'en-IN',
      travelPreferencesJson: { seatPreference: 'WINDOW', mealPreference: 'VEG', defaultCity: 'Kochi' },
      notificationPreferencesJson: { bookingUpdates: true, priceAlerts: true, promotionalOffers: false },
      privacySettingsJson: { shareLocationForDiscovery: true, analyticsConsent: true },
    },
  });

  const existingLocs = await prisma.savedLocation.count({ where: { userId: customer.id } });
  if (existingLocs === 0) {
    await prisma.savedLocation.createMany({
      data: [
        { userId: customer.id, label: 'Home', addressLine: 'Panampilly Nagar, Ernakulam', city: 'Kochi', lat: 9.9665, lng: 76.2981 },
        { userId: customer.id, label: 'Work', addressLine: 'Infopark Phase 2, Kakkanad', city: 'Kochi', lat: 10.0104, lng: 76.3612 },
        { userId: customer.id, label: 'Airport', addressLine: 'Cochin International Airport (COK)', city: 'Kochi', lat: 10.1520, lng: 76.4019 },
      ],
    });
  }

  await prisma.user.upsert({
    where: { phoneE164: '+919900000001' },
    update: { displayName: 'Priya Nair (Ops Admin)', role: 'ADMIN' },
    create: {
      phoneE164: '+919900000001',
      email: 'ops.admin@sutra.local',
      displayName: 'Priya Nair (Ops Admin)',
      role: 'ADMIN',
      preferredLocale: 'en-IN',
    },
  });

  const flags = [
    { key: 'mobility_comparison_enabled', enabled: true, description: 'Enable terms-compliant ride fare comparison across eligible providers' },
    { key: 'bus_sandbox_checkout_enabled', enabled: true, description: 'Allow end-to-end bus sandbox booking & test payments' },
    { key: 'hotel_sandbox_checkout_enabled', enabled: true, description: 'Allow end-to-end hotel sandbox booking & test payments' },
    { key: 'food_demo_checkout_enabled', enabled: true, description: 'Allow demo food ordering walkthrough' },
    { key: 'entertainment_demo_enabled', enabled: true, description: 'Enable cinema seat selection demo experience' },
    { key: 'strict_quote_revalidation', enabled: true, description: 'Always revalidate provider quote server-side before creating payment order' },
  ];

  for (const flag of flags) {
    await prisma.featureFlag.upsert({
      where: { key: flag.key },
      update: { description: flag.description },
      create: flag,
    });
  }

  console.log('Seed complete: categories, providers, integrations, customer (+919876543210), admin (+919900000001), feature flags.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
