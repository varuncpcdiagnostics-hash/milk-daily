import { randomBytes, scryptSync } from 'node:crypto';
import { PrismaClient, Locale, BillingMode } from '@prisma/client';

const prisma = new PrismaClient();

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

const PERMISSIONS: Array<{ code: string; description: string }> = [
  { code: 'org.manage', description: 'Manage organization, policy, and settings' },
  { code: 'users.read', description: 'View staff users and role assignments' },
  { code: 'users.write', description: 'Create and update staff users' },
  { code: 'roles.assign', description: 'Assign roles and hub scopes' },
  { code: 'audit.read', description: 'Read append-only audit logs' },
  { code: 'catalogue.read', description: 'Read catalogue, variants, and prices' },
  { code: 'catalogue.write', description: 'Create and update catalogue, variants, and prices' },
  { code: 'service_areas.read', description: 'View service areas and hubs' },
  { code: 'service_areas.write', description: 'Manage service areas and cutoffs' },
  { code: 'customers.read', description: 'View customer profiles and addresses' },
  { code: 'customers.write', description: 'Update customer profiles and credit limits' },
  { code: 'subscriptions.read', description: 'View customer subscriptions' },
  { code: 'subscriptions.write', description: 'Create or modify subscriptions on behalf of customers' },
  { code: 'orders.read', description: 'View delivery orders and exceptions' },
  { code: 'orders.write', description: 'Manage delivery orders and exceptions' },
  { code: 'inventory.read', description: 'View hub stock balances and batches' },
  { code: 'inventory.adjust', description: 'Post authorized stock counts, transfers, and wastage' },
  { code: 'procurement.read', description: 'View suppliers, purchase orders, and GRNs' },
  { code: 'procurement.write', description: 'Manage suppliers, purchase orders, and GRNs' },
  { code: 'qc.inspect', description: 'Record quality sampling and inspection results' },
  { code: 'qc.release', description: 'Release or quarantine batches after QC' },
  { code: 'routes.read', description: 'View routes, manifests, and rider runs' },
  { code: 'routes.assign', description: 'Assign riders, reorder stops, and dispatch runs' },
  { code: 'delivery.execute', description: 'Execute assigned rider route deliveries and returns' },
  { code: 'finance.read', description: 'View invoices, payments, ledger, and reports' },
  { code: 'finance.post', description: 'Post journals, receipts, expenses, and settlements' },
  { code: 'finance.refund.approve', description: 'Approve refunds and credit notes' },
  { code: 'support.read', description: 'View customer tickets within scope' },
  { code: 'support.write', description: 'Reply and resolve customer tickets' },
  { code: 'marketing.write', description: 'Manage coupons, referrals, and campaign banners' },
  { code: 'reports.read', description: 'View and export operational and financial reports' },
];

const ROLE_DEFINITIONS: Array<{
  code: string;
  name: string;
  description: string;
  permissions: string[];
}> = [
  {
    code: 'OWNER_SUPER_ADMIN',
    name: 'Owner / Super Admin',
    description: 'Full organization policy, permissions, configuration, audit, and all hub oversight',
    permissions: PERMISSIONS.map((p) => p.code),
  },
  {
    code: 'OPERATIONS_ADMIN',
    name: 'Operations Admin',
    description: 'Manage catalogue, service areas, prices, customers, subscriptions, and allocations',
    permissions: [
      'users.read',
      'catalogue.read',
      'catalogue.write',
      'service_areas.read',
      'service_areas.write',
      'customers.read',
      'customers.write',
      'subscriptions.read',
      'subscriptions.write',
      'orders.read',
      'orders.write',
      'inventory.read',
      'routes.read',
      'reports.read',
    ],
  },
  {
    code: 'WAREHOUSE_STAFF',
    name: 'Warehouse Staff',
    description: 'Goods receipt, batches, FEFO allocation, transfers, stock counts, and wastage',
    permissions: [
      'catalogue.read',
      'procurement.read',
      'inventory.read',
      'inventory.adjust',
      'orders.read',
    ],
  },
  {
    code: 'DISTRIBUTION_MANAGER',
    name: 'Distribution Manager',
    description: 'Manage assigned hub, route planning, rider assignment, dispatch, and reconciliation',
    permissions: [
      'service_areas.read',
      'customers.read',
      'orders.read',
      'orders.write',
      'inventory.read',
      'routes.read',
      'routes.assign',
      'reports.read',
    ],
  },
  {
    code: 'DELIVERY_PARTNER',
    name: 'Delivery Partner',
    description: 'Assigned route stops, delivery confirmation, bottle returns, and authorized cash',
    permissions: ['routes.read', 'delivery.execute'],
  },
  {
    code: 'PROCUREMENT_QC',
    name: 'Procurement & QC',
    description: 'Suppliers, purchase orders, receipts, sampling, quality checks, and batch release',
    permissions: ['catalogue.read', 'procurement.read', 'procurement.write', 'qc.inspect', 'qc.release', 'inventory.read'],
  },
  {
    code: 'FINANCE',
    name: 'Finance',
    description: 'Invoices, payment reconciliation, credit notes, refunds, cash settlement, and ledger',
    permissions: [
      'customers.read',
      'orders.read',
      'finance.read',
      'finance.post',
      'finance.refund.approve',
      'reports.read',
    ],
  },
  {
    code: 'SUPPORT_MARKETING',
    name: 'Support & Marketing',
    description: 'Scoped tickets and contact data; coupons, referrals, and campaign banners',
    permissions: [
      'customers.read',
      'orders.read',
      'subscriptions.read',
      'support.read',
      'support.write',
      'marketing.write',
    ],
  },
  {
    code: 'CUSTOMER',
    name: 'Customer',
    description: 'Customer storefront & mobile self-service',
    permissions: ['catalogue.read', 'service_areas.read'],
  },
];

async function main() {
  console.log('Seeding Chennai Pilot Milk Distribution database (synthetic data only)...');

  const org = await prisma.organization.upsert({
    where: { slug: 'nila-chennai-pilot' },
    update: {},
    create: {
      name: 'Nila Dairy Chennai Pilot (Provisional)',
      slug: 'nila-chennai-pilot',
      timezone: 'Asia/Kolkata',
      currency: 'INR',
      status: 'ACTIVE',
    },
  });

  // 1. Permissions & Roles
  const permMap = new Map<string, string>();
  for (const p of PERMISSIONS) {
    const row = await prisma.permission.upsert({
      where: { code: p.code },
      update: { description: p.description },
      create: p,
    });
    permMap.set(p.code, row.id);
  }

  const roleMap = new Map<string, string>();
  for (const roleDef of ROLE_DEFINITIONS) {
    const role = await prisma.role.upsert({
      where: { orgId_code: { orgId: org.id, code: roleDef.code } },
      update: { name: roleDef.name, description: roleDef.description },
      create: {
        orgId: org.id,
        code: roleDef.code,
        name: roleDef.name,
        description: roleDef.description,
      },
    });
    roleMap.set(roleDef.code, role.id);

    for (const permCode of roleDef.permissions) {
      const permId = permMap.get(permCode);
      if (!permId) continue;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: permId } },
        update: {},
        create: { roleId: role.id, permissionId: permId },
      });
    }
  }

  // 2. Synthetic Distributor, Hubs & 3 Chennai Service Areas
  const distributor = await prisma.distributor.upsert({
    where: { orgId_code: { orgId: org.id, code: 'DIST-CHN-CENTRAL' } },
    update: {},
    create: {
      orgId: org.id,
      name: 'Synthetic Central Chennai Distributor',
      code: 'DIST-CHN-CENTRAL',
      contact: '+919000000099',
      state: 'ACTIVE',
    },
  });

  const hubsData = [
    {
      code: 'HUB-KODAMBAKKAM',
      name: 'Kodambakkam Cold Hub (Demo)',
      address: 'Demo Plot 12, Arcot Road, Kodambakkam, Chennai (Illustrative)',
      areaName: 'Kodambakkam',
      pin: '600024',
      cutoffLocal: '21:00',
    },
    {
      code: 'HUB-TNAGAR',
      name: 'T. Nagar Cold Hub (Demo)',
      address: 'Demo Plot 45, North Usman Road, T. Nagar, Chennai (Illustrative)',
      areaName: 'T. Nagar',
      pin: '600017',
      cutoffLocal: '21:00',
    },
    {
      code: 'HUB-VELACHERY',
      name: 'Velachery Cold Hub (Demo)',
      address: 'Demo Plot 88, Velachery Main Road, Chennai (Illustrative)',
      areaName: 'Velachery',
      pin: '600042',
      cutoffLocal: '21:00',
    },
  ];

  const hubMap = new Map<string, string>();
  const serviceAreaMap = new Map<string, string>();

  for (const h of hubsData) {
    const hub = await prisma.warehouse.upsert({
      where: { orgId_code: { orgId: org.id, code: h.code } },
      update: {},
      create: {
        orgId: org.id,
        distributorId: distributor.id,
        name: h.name,
        code: h.code,
        address: h.address,
        type: 'HUB',
        state: 'ACTIVE',
      },
    });
    hubMap.set(h.code, hub.id);

    const existingArea = await prisma.serviceArea.findFirst({
      where: { orgId: org.id, pin: h.pin },
    });
    const area =
      existingArea ??
      (await prisma.serviceArea.create({
        data: {
          orgId: org.id,
          hubId: hub.id,
          name: h.areaName,
          pin: h.pin,
          cutoffLocal: h.cutoffLocal,
          deliveryWindow: '05:30-07:30',
          status: 'ACTIVE',
        },
      }));
    serviceAreaMap.set(h.pin, area.id);
  }

  // 3. Synthetic Staff Accounts (non-production seed credentials)
  const devPasswordHash = hashPassword('PilotDev!2026');
  const adminPasswordHash = hashPassword('admin123');
  const staffSeeds: Array<{
    phone: string;
    email: string;
    staffCode?: string;
    name: string;
    passwordHash?: string;
    roleCode: string;
    hubCode?: string;
    locale: Locale;
  }> = [
    {
      phone: '+919000000000',
      email: 'admin@pilot.example',
      staffCode: 'admin',
      name: 'Platform Admin',
      passwordHash: adminPasswordHash,
      roleCode: 'OWNER_SUPER_ADMIN',
      locale: 'en',
    },
    {
      phone: '+919000000001',
      email: 'owner@pilot.example',
      staffCode: 'owner',
      name: 'Demo Owner Admin',
      roleCode: 'OWNER_SUPER_ADMIN',
      locale: 'en',
    },
    {
      phone: '+919000000002',
      email: 'ops@pilot.example',
      name: 'Demo Operations Admin',
      roleCode: 'OPERATIONS_ADMIN',
      locale: 'en',
    },
    {
      phone: '+919000000003',
      email: 'warehouse@pilot.example',
      name: 'Demo Warehouse Staff',
      roleCode: 'WAREHOUSE_STAFF',
      hubCode: 'HUB-KODAMBAKKAM',
      locale: 'ta',
    },
    {
      phone: '+919000000004',
      email: 'dist.kodam@pilot.example',
      name: 'Demo Distribution Manager',
      roleCode: 'DISTRIBUTION_MANAGER',
      hubCode: 'HUB-KODAMBAKKAM',
      locale: 'ta',
    },
    {
      phone: '+919000000005',
      email: 'rider1@pilot.example',
      name: 'Demo Rider One',
      roleCode: 'DELIVERY_PARTNER',
      hubCode: 'HUB-KODAMBAKKAM',
      locale: 'ta',
    },
    {
      phone: '+919000000006',
      email: 'qc@pilot.example',
      name: 'Demo Procurement QC',
      roleCode: 'PROCUREMENT_QC',
      locale: 'en',
    },
    {
      phone: '+919000000007',
      email: 'finance@pilot.example',
      name: 'Demo Finance Officer',
      roleCode: 'FINANCE',
      locale: 'en',
    },
    {
      phone: '+919000000008',
      email: 'support@pilot.example',
      name: 'Demo Support Lead',
      roleCode: 'SUPPORT_MARKETING',
      locale: 'ml',
    },
  ];

  for (const s of staffSeeds) {
    const pwHash = s.passwordHash ?? devPasswordHash;
    const user = await prisma.user.upsert({
      where: { phoneE164: s.phone },
      update: {
        email: s.email,
        staffCode: s.staffCode ?? null,
        name: s.name,
        passwordHash: pwHash,
        locale: s.locale,
      },
      create: {
        orgId: org.id,
        phoneE164: s.phone,
        email: s.email,
        staffCode: s.staffCode ?? null,
        name: s.name,
        passwordHash: pwHash,
        locale: s.locale,
        status: 'ACTIVE',
      },
    });

    await prisma.preference.upsert({
      where: { userId: user.id },
      update: { locale: s.locale },
      create: { userId: user.id, locale: s.locale, marketingOptIn: false, pushOptIn: true },
    });

    const roleId = roleMap.get(s.roleCode)!;
    const hubId = s.hubCode ? hubMap.get(s.hubCode) ?? null : null;

    const existingAssignment = await prisma.userRole.findFirst({
      where: { userId: user.id, roleId, hubId },
    });
    if (!existingAssignment) {
      await prisma.userRole.create({
        data: { userId: user.id, roleId, hubId },
      });
    }
  }

  // 4. Synthetic Customers (no real PII)
  const customerSeeds: Array<{
    phone: string;
    customerNo: string;
    name: string;
    locale: Locale;
    pin: string;
    line1: string;
    billingMode: BillingMode;
  }> = [
    {
      phone: '+919000000101',
      customerNo: 'CUST-DEMO-001',
      name: 'Ananya Demo (Kodambakkam)',
      locale: 'en',
      pin: '600024',
      line1: 'Flat 2A, Synthetic Residency, Kodambakkam',
      billingMode: 'PREPAID',
    },
    {
      phone: '+919000000102',
      customerNo: 'CUST-DEMO-002',
      name: 'கார்த்திக் டெமோ (T. Nagar)',
      locale: 'ta',
      pin: '600017',
      line1: '14 Demo Street, T. Nagar',
      billingMode: 'PREPAID',
    },
    {
      phone: '+919000000103',
      customerNo: 'CUST-DEMO-003',
      name: 'മീര ഡെമോ (Velachery)',
      locale: 'ml',
      pin: '600042',
      line1: '9 Synthetic Avenue, Velachery',
      billingMode: 'MONTHLY_CREDIT',
    },
  ];

  const customerRoleId = roleMap.get('CUSTOMER')!;
  for (const c of customerSeeds) {
    const user = await prisma.user.upsert({
      where: { phoneE164: c.phone },
      update: { name: c.name, locale: c.locale },
      create: {
        orgId: org.id,
        phoneE164: c.phone,
        name: c.name,
        locale: c.locale,
        status: 'ACTIVE',
      },
    });

    await prisma.preference.upsert({
      where: { userId: user.id },
      update: { locale: c.locale },
      create: { userId: user.id, locale: c.locale, marketingOptIn: true, pushOptIn: true },
    });

    const hasRole = await prisma.userRole.findFirst({
      where: { userId: user.id, roleId: customerRoleId, hubId: null },
    });
    if (!hasRole) {
      await prisma.userRole.create({
        data: { userId: user.id, roleId: customerRoleId, hubId: null },
      });
    }

    const customer = await prisma.customer.upsert({
      where: { userId: user.id },
      update: { name: c.name, billingMode: c.billingMode },
      create: {
        orgId: org.id,
        userId: user.id,
        customerNo: c.customerNo,
        name: c.name,
        billingMode: c.billingMode,
        creditLimitPaise: c.billingMode === 'MONTHLY_CREDIT' ? 500000n : 0n,
      },
    });

    const existingAddr = await prisma.address.findFirst({
      where: { customerId: customer.id, isDefault: true, active: true },
    });
    if (!existingAddr) {
      await prisma.address.create({
        data: {
          orgId: org.id,
          customerId: customer.id,
          line1: c.line1,
          city: 'Chennai',
          state: 'Tamil Nadu',
          pin: c.pin,
          serviceAreaId: serviceAreaMap.get(c.pin) ?? null,
          isDefault: true,
          active: true,
        },
      });
    }
  }

  // 5. Tax Categories
  const taxZero = await prisma.taxCategory.upsert({
    where: { orgId_code: { orgId: org.id, code: 'GST_0' } },
    update: {},
    create: {
      orgId: org.id,
      code: 'GST_0',
      label: 'Exempt Fresh Dairy (0%)',
      rateBps: 0,
      effectiveFrom: new Date('2026-01-01'),
    },
  });

  const taxFive = await prisma.taxCategory.upsert({
    where: { orgId_code: { orgId: org.id, code: 'GST_5' } },
    update: {},
    create: {
      orgId: org.id,
      code: 'GST_5',
      label: 'Dairy & Value-Added (5%)',
      rateBps: 500,
      effectiveFrom: new Date('2026-01-01'),
    },
  });

  // 6. 7 Categories + 10 SKUs with en/ta/ml translations & illustrative prices
  const categorySeeds = [
    { slug: 'fresh-milk', sortOrder: 1, en: 'Fresh Milk', ta: 'புதிய பால்', ml: 'ഫ്രഷ് പാൽ' },
    { slug: 'a2-desi-milk', sortOrder: 2, en: 'A2 & Desi Milk', ta: 'A2 நாட்டு மாட்டுப் பால்', ml: 'A2 നാടൻ പശുവിൻ പാൽ' },
    { slug: 'curd-buttermilk', sortOrder: 3, en: 'Curd & Buttermilk', ta: 'தயிர் மற்றும் மோர்', ml: 'തൈരും മോരും' },
    { slug: 'paneer-cheese', sortOrder: 4, en: 'Paneer & Cheese', ta: 'பன்னீர் மற்றும் சீஸ்', ml: 'പനീറും ചീസും' },
    { slug: 'ghee-butter', sortOrder: 5, en: 'Ghee & Butter', ta: 'நெய் மற்றும் வெண்ணெய்', ml: 'നെയ്യും വെണ്ണയും' },
    { slug: 'farm-eggs', sortOrder: 6, en: 'Farm Eggs', ta: 'பண்ணை முட்டைகள்', ml: 'ഫാം മുട്ടകൾ' },
    { slug: 'bakery-batter', sortOrder: 7, en: 'Bread & Batter', ta: 'ரொட்டி மற்றும் மாவு', ml: 'ബ്രെഡും മാവും' },
  ];

  const catMap = new Map<string, string>();
  for (const cat of categorySeeds) {
    const row = await prisma.category.upsert({
      where: { orgId_slug: { orgId: org.id, slug: cat.slug } },
      update: { sortOrder: cat.sortOrder },
      create: { orgId: org.id, slug: cat.slug, sortOrder: cat.sortOrder, active: true },
    });
    catMap.set(cat.slug, row.id);

    for (const loc of ['en', 'ta', 'ml'] as const) {
      await prisma.categoryTranslation.upsert({
        where: { categoryId_locale: { categoryId: row.id, locale: loc } },
        update: { name: cat[loc] },
        create: { categoryId: row.id, locale: loc, name: cat[loc] },
      });
    }
  }

  const skuSeeds = [
    {
      categorySlug: 'fresh-milk',
      productSlug: 'farm-cow-milk',
      sku: 'NILA-COW-500',
      packSize: 500,
      unit: 'ml',
      baseVolumeMl: 500,
      baseWeightG: null,
      returnable: false,
      pricePaise: 3200n,
      taxId: taxZero.id,
      tags: ['vegetarian', 'pasteurized'],
      names: {
        en: 'Farm Fresh Cow Milk',
        ta: 'பண்ணை பசும்பால்',
        ml: 'ഫാം ഫ്രഷ് പശുവിൻ പാൽ',
      },
      descriptions: {
        en: 'Chilled at 4°C and delivered before sunrise (illustrative pilot SKU).',
        ta: '4°C குளிரூட்டப்பட்டு விடியலுக்கு முன் வழங்கப்படும் பசும்பால்.',
        ml: '4°C തണുപ്പിച്ച് സൂര്യോദയത്തിന് മുമ്പ് എത്തിക്കുന്ന ശുദ്ധമായ പാൽ.',
      },
    },
    {
      categorySlug: 'fresh-milk',
      productSlug: 'rich-buffalo-milk',
      sku: 'NILA-BUF-500',
      packSize: 500,
      unit: 'ml',
      baseVolumeMl: 500,
      baseWeightG: null,
      returnable: false,
      pricePaise: 4200n,
      taxId: taxZero.id,
      tags: ['vegetarian', 'high-cream'],
      names: {
        en: 'Creamy Buffalo Milk',
        ta: 'கிரீமி எருமைப் பால்',
        ml: 'ക്രീമി എരുമപ്പാൽ',
      },
      descriptions: {
        en: 'Thick, rich milk ideal for filter coffee and homemade curd.',
        ta: 'பில்டர் காபி மற்றும் தயிருக்கு ஏற்ற கெட்டியான பால்.',
        ml: 'ഫിൽട്ടർ കോഫിക്കും തൈരിനും അനുയോജ്യമായ കട്ടിയുള്ള പാൽ.',
      },
    },
    {
      categorySlug: 'fresh-milk',
      productSlug: 'low-fat-toned-milk',
      sku: 'NILA-TONED-500',
      packSize: 500,
      unit: 'ml',
      baseVolumeMl: 500,
      baseWeightG: null,
      returnable: false,
      pricePaise: 2900n,
      taxId: taxZero.id,
      tags: ['vegetarian', 'low-fat'],
      names: {
        en: 'Daily Toned Milk',
        ta: 'தினசரி டோன்ட் பால்',
        ml: 'ഡെയ്‌ലി ടോൺഡ് പാൽ',
      },
      descriptions: {
        en: 'Light everyday dairy milk with balanced SNF.',
        ta: 'தினசரி பயன்பாட்டிற்கான சமச்சீர் கொழுப்பு குறைந்த பால்.',
        ml: 'ദൈനംദിന ഉപയോഗത്തിന് അനുയോജ്യമായ കൊഴുപ്പ് കുറഞ്ഞ പാൽ.',
      },
    },
    {
      categorySlug: 'a2-desi-milk',
      productSlug: 'a2-gir-cow-milk-glass',
      sku: 'NILA-A2-500G',
      packSize: 500,
      unit: 'ml',
      baseVolumeMl: 500,
      baseWeightG: null,
      returnable: true,
      pricePaise: 5800n,
      taxId: taxZero.id,
      tags: ['vegetarian', 'glass-bottle', 'a2'],
      names: {
        en: 'A2 Desi Cow Milk (Returnable Glass)',
        ta: 'A2 நாட்டு மாட்டுப் பால் (கண்ணாடி பாட்டில்)',
        ml: 'A2 നാടൻ പശുവിൻ പാൽ (ഗ്ലാസ് ബോട്ടിൽ)',
      },
      descriptions: {
        en: 'Delivered in sanitized returnable glass bottles.',
        ta: 'சுத்திகரிக்கப்பட்ட கண்ணாடி பாட்டிலில் வழங்கப்படுகிறது.',
        ml: 'ശുദ്ധീകരിച്ച ഗ്ലാസ് ബോട്ടിലുകളിൽ വിതരണം ചെയ്യുന്നു.',
      },
    },
    {
      categorySlug: 'curd-buttermilk',
      productSlug: 'set-homestyle-curd',
      sku: 'NILA-CURD-400',
      packSize: 400,
      unit: 'g',
      baseVolumeMl: null,
      baseWeightG: 400,
      returnable: false,
      pricePaise: 3800n,
      taxId: taxZero.id,
      tags: ['vegetarian', 'probiotic'],
      names: {
        en: 'Homestyle Set Curd',
        ta: 'வீட்டு முறை கெட்டித் தயிர்',
        ml: 'നാടൻ കട്ടത്തൈര്',
      },
      descriptions: {
        en: 'Mildly tangy probiotic curd cup.',
        ta: 'இயற்கையான புரோபயாடிக் கெட்டித் தயிர்.',
        ml: 'സ്വാഭാവിക പ്രോബയോട്ടിക് കട്ടത്തൈര്.',
      },
    },
    {
      categorySlug: 'curd-buttermilk',
      productSlug: 'spiced-neer-mor',
      sku: 'NILA-MOR-250',
      packSize: 250,
      unit: 'ml',
      baseVolumeMl: 250,
      baseWeightG: null,
      returnable: false,
      pricePaise: 2200n,
      taxId: taxFive.id,
      tags: ['vegetarian'],
      names: {
        en: 'Spiced Buttermilk (Neer Mor)',
        ta: 'மசாலா நீர்மோர்',
        ml: 'മസാല സംഭാരം',
      },
      descriptions: {
        en: 'Chilled buttermilk with curry leaves and ginger.',
        ta: 'கறிவேப்பிலை மற்றும் இஞ்சி சேர்த்த குளிர்ந்த நீர்மோர்.',
        ml: 'കറിവേപ്പിലയും ഇഞ്ചിയും ചേർത്ത തണുത്ത സംഭാരം.',
      },
    },
    {
      categorySlug: 'paneer-cheese',
      productSlug: 'malai-fresh-paneer',
      sku: 'NILA-PAN-200',
      packSize: 200,
      unit: 'g',
      baseVolumeMl: null,
      baseWeightG: 200,
      returnable: false,
      pricePaise: 9500n,
      taxId: taxFive.id,
      tags: ['vegetarian', 'high-protein'],
      names: {
        en: 'Soft Malai Paneer',
        ta: 'மென்மையான மலாய் பன்னீர்',
        ml: 'സോഫ്റ്റ് മലായ് പനീർ',
      },
      descriptions: {
        en: 'Freshly coagulated soft cottage cheese cubes.',
        ta: 'புதிய மென்மையான பன்னீர் துண்டுகள்.',
        ml: 'ശുദ്ധമായ സോഫ്റ്റ് പനീർ.',
      },
    },
    {
      categorySlug: 'ghee-butter',
      productSlug: 'cultured-cow-ghee',
      sku: 'NILA-GHEE-500',
      packSize: 500,
      unit: 'ml',
      baseVolumeMl: 500,
      baseWeightG: null,
      returnable: false,
      pricePaise: 39500n,
      taxId: taxFive.id,
      tags: ['vegetarian'],
      names: {
        en: 'Aromatic Cultured Cow Ghee',
        ta: 'மணமணக்கும் பசு நெய்',
        ml: 'ശുദ്ധമായ പശുവിൻ നെയ്യ്',
      },
      descriptions: {
        en: 'Slow-simmered granular cow ghee.',
        ta: 'மணல் மணலான சுத்தமான பசு நெய்.',
        ml: 'പരമ്പരാഗത രീതിയിൽ തയ്യാറാക്കിയ നെയ്യ്.',
      },
    },
    {
      categorySlug: 'farm-eggs',
      productSlug: 'free-range-brown-eggs',
      sku: 'NILA-EGG-6',
      packSize: 6,
      unit: 'pcs',
      baseVolumeMl: null,
      baseWeightG: 330,
      returnable: false,
      pricePaise: 6600n,
      taxId: taxZero.id,
      tags: ['eggetarian'],
      names: {
        en: 'Country Brown Eggs (6 Pack)',
        ta: 'நாட்டுக்கோழி முட்டை (6 எண்ணம்)',
        ml: 'നാടൻ ബ്രൗൺ മുട്ട (6 എണ്ണം)',
      },
      descriptions: {
        en: 'Sorted and dated farm eggs.',
        ta: 'தரம் பிரிக்கப்பட்ட புதிய முட்டைகள்.',
        ml: 'തിരഞ്ഞെടുത്ത ഫ്രഷ് മുട്ടകൾ.',
      },
    },
    {
      categorySlug: 'bakery-batter',
      productSlug: 'stoneground-idli-dosa-batter',
      sku: 'NILA-BATTER-1000',
      packSize: 1000,
      unit: 'g',
      baseVolumeMl: null,
      baseWeightG: 1000,
      returnable: false,
      pricePaise: 6800n,
      taxId: taxFive.id,
      tags: ['vegan', 'no-preservatives'],
      names: {
        en: 'Stoneground Idli & Dosa Batter',
        ta: 'ஆட்டுக்கல் இட்லி தோசை மாவு',
        ml: 'കല്ലിൽ അരച്ച ഇഡ്ഡലി ദോശ മാവ്',
      },
      descriptions: {
        en: 'Fermented overnight without soda or preservatives.',
        ta: 'சோடா இல்லாமல் இயற்கையாக புளிக்கவைத்த மாவு.',
        ml: 'സോഡയോ പ്രിസർവേറ്റീവുകളോ ഇല്ലാതെ തയ്യാറാക്കിയ മാവ്.',
      },
    },
  ];

  for (const item of skuSeeds) {
    const categoryId = catMap.get(item.categorySlug)!;
    const product = await prisma.product.upsert({
      where: { orgId_slug: { orgId: org.id, slug: item.productSlug } },
      update: { categoryId, dietaryTags: item.tags },
      create: {
        orgId: org.id,
        categoryId,
        slug: item.productSlug,
        dietaryTags: item.tags,
        brand: 'Nila Pilot',
        active: true,
      },
    });

    for (const loc of ['en', 'ta', 'ml'] as const) {
      await prisma.productTranslation.upsert({
        where: { productId_locale: { productId: product.id, locale: loc } },
        update: { name: item.names[loc], description: item.descriptions[loc] },
        create: {
          productId: product.id,
          locale: loc,
          name: item.names[loc],
          description: item.descriptions[loc],
        },
      });
    }

    const variant = await prisma.productVariant.upsert({
      where: { orgId_sku: { orgId: org.id, sku: item.sku } },
      update: {
        packSize: item.packSize,
        unit: item.unit,
        baseVolumeMl: item.baseVolumeMl,
        baseWeightG: item.baseWeightG,
        returnable: item.returnable,
      },
      create: {
        orgId: org.id,
        productId: product.id,
        sku: item.sku,
        packSize: item.packSize,
        unit: item.unit,
        baseVolumeMl: item.baseVolumeMl,
        baseWeightG: item.baseWeightG,
        returnable: item.returnable,
        active: true,
      },
    });

    const existingPrice = await prisma.price.findFirst({
      where: { variantId: variant.id, serviceAreaId: null },
    });
    if (!existingPrice) {
      await prisma.price.create({
        data: {
          orgId: org.id,
          variantId: variant.id,
          serviceAreaId: null,
          amountPaise: item.pricePaise,
          taxCategoryId: item.taxId,
          validFrom: new Date('2026-01-01'),
        },
      });
    }
  }

  // 7. Synthetic Operational Seed (Subscriptions, Orders, Procurement/QC/Stock, Routes, Finance, Marketing, Support)
  const kodamHubId = hubMap.get('HUB-KODAMBAKKAM')!;
  const tnagarHubId = hubMap.get('HUB-TNAGAR')!;
  const cowMilkVariant = await prisma.productVariant.findUniqueOrThrow({
    where: { orgId_sku: { orgId: org.id, sku: 'NILA-COW-500' } },
  });
  const curdVariant = await prisma.productVariant.findUniqueOrThrow({
    where: { orgId_sku: { orgId: org.id, sku: 'NILA-CURD-400' } },
  });

  const seededCustomers = await prisma.customer.findMany({
    where: { orgId: org.id },
    include: { addresses: true },
    orderBy: { customerNo: 'asc' },
  });

  // Wallets for customers
  for (const cust of seededCustomers) {
    const wallet = await prisma.wallet.upsert({
      where: { customerId: cust.id },
      update: {},
      create: {
        customerId: cust.id,
        balancePaise: cust.billingMode === 'PREPAID' ? 150000n : 0n,
        reservedPaise: 0n,
      },
    });
    if (cust.billingMode === 'PREPAID') {
      await prisma.walletLedger.upsert({
        where: { sourceKey: `seed-recharge:${cust.customerNo}` },
        update: {},
        create: {
          walletId: wallet.id,
          type: 'RECHARGE',
          deltaBalance: 150000n,
          deltaReserved: 0n,
          sourceKey: `seed-recharge:${cust.customerNo}`,
          referenceType: 'SEED',
          referenceId: cust.id,
        },
      });
    }
  }

  // Subscriptions & Sample Orders
  const firstCustomer = seededCustomers[0];
  const secondCustomer = seededCustomers[1];
  if (firstCustomer && firstCustomer.addresses[0]) {
    const existingSub = await prisma.subscription.findFirst({
      where: { customerId: firstCustomer.id, variantId: cowMilkVariant.id },
    });
    if (!existingSub) {
      await prisma.subscription.create({
        data: {
          orgId: org.id,
          customerId: firstCustomer.id,
          addressId: firstCustomer.addresses[0].id,
          variantId: cowMilkVariant.id,
          state: 'ACTIVE',
          startDate: new Date('2026-12-20'),
          billingMode: 'PREPAID',
          schedules: {
            create: {
              effectiveFrom: new Date('2026-12-20'),
              frequency: 'DAILY',
              anchorDate: new Date('2026-12-20'),
              weekdays: [],
              quantity: 2,
            },
          },
        },
      });
    }

    const orderKey = `seed-order:${firstCustomer.customerNo}:2026-12-24`;
    const sampleOrder = await prisma.order.upsert({
      where: { groupingKey: orderKey },
      update: {},
      create: {
        orgId: org.id,
        customerId: firstCustomer.id,
        addressId: firstCustomer.addresses[0].id,
        hubId: kodamHubId,
        serviceDate: new Date('2026-12-24'),
        groupingKey: orderKey,
        orderNo: 'ORD-CHN-20261224-001',
        fulfillmentState: 'ALLOCATED',
        paymentState: 'AUTHORIZED',
        subtotalPaise: 6400n,
        totalPaise: 6400n,
        items: {
          create: {
            variantId: cowMilkVariant.id,
            serviceDate: new Date('2026-12-24'),
            sourceKey: `seed-item:${firstCustomer.customerNo}:2026-12-24`,
            requestedQty: 2,
            deliveredQty: 0,
            unitPricePaise: 3200n,
            totalPaise: 6400n,
          },
        },
      },
    });

    // Delivery Agent, Route & Route Run
    const riderUser = await prisma.user.findUnique({ where: { email: 'rider1@pilot.example' } });
    if (riderUser) {
      const agent = await prisma.deliveryAgent.upsert({
        where: { userId: riderUser.id },
        update: {},
        create: {
          userId: riderUser.id,
          hubId: kodamHubId,
          employeeCode: 'RIDER-CHN-01',
          state: 'ACTIVE',
        },
      });
      const route = await prisma.route.upsert({
        where: { hubId_code: { hubId: kodamHubId, code: 'RTE-KODAM-A' } },
        update: {},
        create: {
          orgId: org.id,
          hubId: kodamHubId,
          name: 'Kodambakkam Morning Loop A',
          code: 'RTE-KODAM-A',
          active: true,
        },
      });
      const run = await prisma.routeRun.upsert({
        where: {
          routeId_serviceDate_runNo: {
            routeId: route.id,
            serviceDate: new Date('2026-12-24'),
            runNo: 'RUN-001',
          },
        },
        update: {},
        create: {
          routeId: route.id,
          serviceDate: new Date('2026-12-24'),
          runNo: 'RUN-001',
          agentId: agent.id,
          state: 'DISPATCHED',
        },
      });
      await prisma.delivery.upsert({
        where: { orderId: sampleOrder.id },
        update: {},
        create: {
          runId: run.id,
          orderId: sampleOrder.id,
          stopSequence: 1,
          state: 'PENDING',
        },
      });
    }

    // Invoice & Support Ticket
    await prisma.invoice.upsert({
      where: { orgId_invoiceNo: { orgId: org.id, invoiceNo: 'INV-CHN-2026-0001' } },
      update: {},
      create: {
        orgId: org.id,
        customerId: firstCustomer.id,
        invoiceNo: 'INV-CHN-2026-0001',
        periodStart: new Date('2026-12-01'),
        periodEnd: new Date('2026-12-23'),
        subtotalPaise: 64000n,
        taxPaise: 0n,
        discountPaise: 0n,
        totalPaise: 64000n,
        state: 'ISSUED',
        dueDate: new Date('2026-12-31'),
      },
    });

    const existingTicket = await prisma.ticket.findFirst({
      where: { customerId: firstCustomer.id },
    });
    if (!existingTicket) {
      await prisma.ticket.create({
        data: {
          orgId: org.id,
          customerId: firstCustomer.id,
          orderId: sampleOrder.id,
          subject: 'Gate code note for early morning delivery',
          category: 'OTHER',
          priority: 'MEDIUM',
          status: 'OPEN',
        },
      });
    }
  }

  if (secondCustomer && secondCustomer.addresses[0]) {
    const existingPaused = await prisma.subscription.findFirst({
      where: { customerId: secondCustomer.id, variantId: curdVariant.id },
    });
    if (!existingPaused) {
      await prisma.subscription.create({
        data: {
          orgId: org.id,
          customerId: secondCustomer.id,
          addressId: secondCustomer.addresses[0].id,
          variantId: curdVariant.id,
          state: 'PAUSED',
          startDate: new Date('2026-12-15'),
          billingMode: 'PREPAID',
          schedules: {
            create: {
              effectiveFrom: new Date('2026-12-15'),
              frequency: 'ALTERNATE',
              anchorDate: new Date('2026-12-15'),
              weekdays: [],
              quantity: 1,
            },
          },
          pauses: {
            create: {
              fromDate: new Date('2026-12-24'),
              toDate: new Date('2026-12-27'),
              reason: 'Out of station (demo)',
            },
          },
        },
      });
    }
  }

  // Supplier, PO, StockBatch, QualityCheck, StockBalance
  const supplier = await prisma.supplier.upsert({
    where: { orgId_supplierCode: { orgId: org.id, supplierCode: 'SUP-KAVERI-DEMO' } },
    update: {},
    create: {
      orgId: org.id,
      name: 'Synthetic Kaveri Chilling Farm',
      supplierCode: 'SUP-KAVERI-DEMO',
      termsDays: 15,
      licenseRef: 'FSSAI-DEMO-100234',
      state: 'ACTIVE',
    },
  });

  await prisma.purchaseOrder.upsert({
    where: { orgId_poNo: { orgId: org.id, poNo: 'PO-CHN-2026-001' } },
    update: {},
    create: {
      orgId: org.id,
      supplierId: supplier.id,
      hubId: kodamHubId,
      poNo: 'PO-CHN-2026-001',
      state: 'APPROVED',
      totalPaise: 500000n,
      expectedDate: new Date('2026-12-24'),
      items: {
        create: {
          variantId: cowMilkVariant.id,
          orderedQty: 200,
          receivedQty: 200,
          unitCostPaise: 2500n,
        },
      },
    },
  });

  const batch = await prisma.stockBatch.upsert({
    where: {
      variantId_supplierId_lotNo: {
        variantId: cowMilkVariant.id,
        supplierId: supplier.id,
        lotNo: 'LOT-20261223-A',
      },
    },
    update: {},
    create: {
      orgId: org.id,
      variantId: cowMilkVariant.id,
      supplierId: supplier.id,
      lotNo: 'LOT-20261223-A',
      manufacturedOn: new Date('2026-12-23'),
      expiresOn: new Date('2026-12-26'),
      qualityState: 'RELEASED',
      costPaise: 2500n,
    },
  });

  const qcUser = await prisma.user.findUnique({ where: { email: 'qc@pilot.example' } });
  if (qcUser) {
    const existingQc = await prisma.qualityCheck.findFirst({ where: { batchId: batch.id } });
    if (!existingQc) {
      await prisma.qualityCheck.create({
        data: {
          batchId: batch.id,
          checkedBy: qcUser.id,
          fatPct: 4.3,
          snfPct: 8.6,
          temperatureC: 3.8,
          method: 'Lactoscan + Methylene Blue',
          result: 'PASS',
          reviewedBy: qcUser.id,
        },
      });
    }
  }

  await prisma.stockBalance.upsert({
    where: { hubId_batchId: { hubId: kodamHubId, batchId: batch.id } },
    update: {},
    create: {
      hubId: kodamHubId,
      batchId: batch.id,
      onHand: 200,
      reserved: 2,
    },
  });

  await prisma.stockBalance.upsert({
    where: { hubId_batchId: { hubId: tnagarHubId, batchId: batch.id } },
    update: {},
    create: {
      hubId: tnagarHubId,
      batchId: batch.id,
      onHand: 120,
      reserved: 0,
    },
  });

  // Chart of Accounts & Balanced Journal Entry
  const cashAcc = await prisma.account.upsert({
    where: { orgId_accountCode: { orgId: org.id, accountCode: '1010' } },
    update: {},
    create: { orgId: org.id, accountCode: '1010', name: 'Bank & Gateway Clearing', type: 'ASSET' },
  });
  const walletLiabAcc = await prisma.account.upsert({
    where: { orgId_accountCode: { orgId: org.id, accountCode: '2100' } },
    update: {},
    create: { orgId: org.id, accountCode: '2100', name: 'Customer Prepaid Wallet Liability', type: 'LIABILITY' },
  });

  await prisma.journalEntry.upsert({
    where: { sourceKey: 'seed-journal:2026-12-23-opening' },
    update: {},
    create: {
      orgId: org.id,
      journalNo: 'JRN-2026-0001',
      postingDate: new Date('2026-12-23'),
      description: 'Demo prepaid wallet recharge clearing',
      sourceKey: 'seed-journal:2026-12-23-opening',
      status: 'POSTED',
      lines: {
        create: [
          { accountId: cashAcc.id, debitPaise: 300000n, creditPaise: 0n },
          { accountId: walletLiabAcc.id, debitPaise: 0n, creditPaise: 300000n },
        ],
      },
    },
  });

  // Marketing Coupon
  await prisma.coupon.upsert({
    where: { orgId_code: { orgId: org.id, code: 'MORNING10' } },
    update: {},
    create: {
      orgId: org.id,
      code: 'MORNING10',
      type: 'PERCENT',
      value: 10,
      minOrderPaise: 5000n,
      maxDiscountPaise: 5000n,
      validFrom: new Date('2026-12-01'),
      validUntil: new Date('2027-03-31'),
      active: true,
    },
  });

  // Organization Settings
  await prisma.setting.upsert({
    where: {
      scopeType_scopeId_key: { scopeType: 'ORG', scopeId: org.id, key: 'pilot_policy' },
    },
    update: {},
    create: {
      orgId: org.id,
      scopeType: 'ORG',
      scopeId: org.id,
      key: 'pilot_policy',
      valueJson: {
        defaultCutoffLocal: '21:00',
        defaultDeliveryWindow: '05:30-07:30',
        allowMonthlyCreditForApprovedOnly: true,
      },
    },
  });

  console.log('Seed completed cleanly.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
