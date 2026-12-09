import type {
  BackgroundMusicConfig,
  BannerSettings,
  BannerSlideItem,
  Category,
  GloryPackage,
  ManagedFile,
  PaymentSettings,
  ServiceCategoryCard,
  Tool,
  TopupProduct,
  WebsitePublicSettings,
} from '../types';

import { CARD_BANNER_IMAGES } from '../config/banners';

export const DEMO_IMAGES = {
  hero: CARD_BANNER_IMAGES.hero,
  freefire: CARD_BANNER_IMAGES.diamondTopup,
  glory: CARD_BANNER_IMAGES.gloryBot,
  automation: CARD_BANNER_IMAGES.automationTool,
  security: CARD_BANNER_IMAGES.securityTool,
  avatar: CARD_BANNER_IMAGES.avatar,
};

export const DEFAULT_BANNER_SETTINGS: BannerSettings = {
  mobileHeightPx: 210,
  desktopHeightPx: 340,
  widthMode: 'boxed',
  maxWidthPx: 1280,
  objectFit: 'cover',
  borderRadiusPx: 20,
};

export const DEFAULT_BACKGROUND_MUSIC: BackgroundMusicConfig = {
  enabled: false,
  audioUrl: '',
  fileName: '',
  volume: 45,
};

export const DEFAULT_PUBLIC_SETTINGS: WebsitePublicSettings = {
  id: 'public',
  siteName: 'FF LALA HUB',
  pageTitle: 'FF LALA HUB',
  siteLogoUrl: '',
  siteLogoStoragePath: '',
  faviconUrl: '',
  primaryAccentColor: '#12B83B',
  currency: 'BDT',
  appVersion: 2,
  bannerSettings: DEFAULT_BANNER_SETTINGS,
  tagline: 'Digital Marketplace',
  heroTitle: 'Digital Tools & Gaming Services',
  heroSubtitle: 'Curated scripts, utilities, and verified Free Fire top-up packages.',
  heroCtaPrimary: 'Browse Tools',
  heroCtaSecondary: 'Gaming Store',
  heroImageUrl: DEMO_IMAGES.hero,
  aboutHeadline: 'Builder, Toolmaker & Digital Systems Architect',
  aboutBio:
    'FF LALA HUB is my centralized workspace for publishing clean automation scripts, web utilities, security helpers, and managed gaming services. Every package listed here is maintained, documented, and supported directly.',
  aboutProfileImage: DEMO_IMAGES.avatar,
  aboutSkills: [
    'TypeScript & React Architecture',
    'Python Automation & CLI Tooling',
    'Firebase & Cloud Security Rules',
    'API Integration & Bot Systems',
    'UI/UX Systems Design',
    'Gaming Community Operations',
  ],
  aboutProjects: [
    {
      title: 'Modular CLI Deployment Kit',
      summary: 'Automated release packaging and checksum verification workflow for independent creators.',
      stack: 'Python · Shell · JSON',
    },
    {
      title: 'Firestore Zero-Trust Ruleset',
      summary: 'Role-verified database schema and PII-isolated order tracking system for digital storefronts.',
      stack: 'TypeScript · Firebase · Security Rules',
    },
    {
      title: 'Guild Glory Coordination Suite',
      summary: 'Scheduled clan point tracking and fulfillment pipeline for competitive mobile squads.',
      stack: 'Node.js · Automation · Webhooks',
    },
  ],
  contactEmail: '',
  phoneNumber: '',
  whatsappUrl: '',
  telegramUrl: '',
  facebookUrl: '',
  githubUrl: '',
  discordUrl: '',
  youtubeUrl: '',
  footerNote: 'Digital tools, scripts, and verified gaming services.',
  sliderAutoPlayMs: 4000,
  bottomNavItems: [
    { id: 'home', label: 'Home', to: '/', enabled: true },
    { id: 'services', label: 'Services', to: '/gaming-store', matchPrefix: '/gaming-store', enabled: true },
    { id: 'track', label: 'Track', to: '/track-order', matchPrefix: '/track-order', enabled: true },
    { id: 'contact', label: 'Contact', to: '/contact', matchPrefix: '/contact', enabled: true },
  ],
  announcementBar: {
    enabled: false,
    text: 'Welcome to FF LALA HUB — Fast UID top-ups and verified digital tools.',
  },
  maintenanceMode: {
    enabled: false,
    message: 'FF LALA HUB is currently undergoing scheduled maintenance. Please check back shortly.',
  },
  backgroundMusic: DEFAULT_BACKGROUND_MUSIC,
  catalogInitialized: false,
};

export const DEFAULT_PAYMENT_SETTINGS: PaymentSettings = {
  id: 'payments',
  currency: 'BDT',
  methods: [
    {
      id: 'bkash',
      name: 'bKash',
      accountNumber: 'Configure in Admin Payment Settings',
      accountType: 'Personal / Send Money',
      instructions:
        'Send the exact order amount via bKash Send Money, then paste your bKash Transaction ID (TrxID) below for Admin verification.',
      isEnabled: true,
    },
    {
      id: 'nagad',
      name: 'Nagad',
      accountNumber: 'Configure in Admin Payment Settings',
      accountType: 'Personal / Send Money',
      instructions:
        'Complete your transfer using Nagad Send Money and enter the Transaction ID below. Orders are verified manually by Admin.',
      isEnabled: true,
    },
    {
      id: 'rocket',
      name: 'Rocket',
      accountNumber: 'Configure in Admin Payment Settings',
      accountType: 'Personal',
      instructions:
        'Send payment via Rocket and submit your transaction reference code for manual verification.',
      isEnabled: true,
    },
  ],
};

export const DEMO_CATEGORIES: Omit<Category, 'createdAt' | 'updatedAt'>[] = [
  {
    id: 'cat-automation',
    name: 'Automation Scripts',
    slug: 'automation-scripts',
    description: 'Python and Node.js utilities to automate repetitive workflows.',
    sortOrder: 1,
  },
  {
    id: 'cat-security',
    name: 'Security & Audit',
    slug: 'security-audit',
    description: 'Integrity checkers, checksum tools, and rule validators.',
    sortOrder: 2,
  },
  {
    id: 'cat-web-kits',
    name: 'Web & UI Kits',
    slug: 'web-ui-kits',
    description: 'Reusable frontend templates, JSON schemas, and CSS utilities.',
    sortOrder: 3,
  },
  {
    id: 'cat-gaming-utils',
    name: 'Gaming Utilities',
    slug: 'gaming-utilities',
    description: 'Tournament calculators, sensitivity planners, and clan tools.',
    sortOrder: 4,
  },
];

export const DEMO_FILES: Omit<ManagedFile, 'createdAt' | 'updatedAt'>[] = [
  {
    id: 'file-taskflow-py',
    fileName: 'lala-taskflow-runner.py',
    extension: 'py',
    mimeType: 'text/x-python',
    sizeBytes: 1420,
    sizeLabel: '1.4 KB',
    version: '1.4.2',
    visibility: 'PUBLIC',
    storageType: 'inline_text',
    inlineContent: `#!/usr/bin/env python3
"""LALA DIGITAL — TaskFlow Batch Runner v1.4.2
Safe local directory organizer and JSON manifest generator.
"""
import json
import os
from datetime import datetime

def scan_workspace(target_dir: str = ".") -> dict:
    files = [f for f in os.listdir(target_dir) if os.path.isfile(os.path.join(target_dir, f))]
    return {
        "scanned_at": datetime.utcnow().isoformat(),
        "total_files": len(files),
        "files": sorted(files),
    }

if __name__ == "__main__":
    report = scan_workspace()
    print(json.dumps(report, indent=2))
`,
    toolId: 'tool-taskflow-cli',
    uploadedBy: 'demo-seed',
  },
  {
    id: 'file-hashguard-py',
    fileName: 'hashguard-verifier.py',
    extension: 'py',
    mimeType: 'text/x-python',
    sizeBytes: 1180,
    sizeLabel: '1.2 KB',
    version: '2.1.0',
    visibility: 'PUBLIC',
    storageType: 'inline_text',
    inlineContent: `#!/usr/bin/env python3
"""LALA DIGITAL — HashGuard SHA-256 File Integrity Verifier v2.1.0"""
import hashlib
import sys

def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python hashguard-verifier.py <file_path>")
        sys.exit(1)
    print(f"SHA-256: {sha256_file(sys.argv[1])}")
`,
    toolId: 'tool-hashguard',
    uploadedBy: 'demo-seed',
  },
  {
    id: 'file-tokens-json',
    fileName: 'dark-cyber-design-tokens.json',
    extension: 'json',
    mimeType: 'application/json',
    sizeBytes: 860,
    sizeLabel: '0.9 KB',
    version: '1.0.4',
    visibility: 'PUBLIC',
    storageType: 'inline_text',
    inlineContent: JSON.stringify(
      {
        brand: 'LALA DIGITAL',
        version: '1.0.4',
        colors: {
          backgroundPrimary: '#080B14',
          backgroundSecondary: '#0D1324',
          surfaceCard: '#111827',
          accentElectricBlue: '#3478F6',
          accentViolet: '#8B5CF6',
          accentCyan: '#22D3EE',
          textPrimary: '#F8FAFC',
          textSecondary: '#94A3B8',
        },
        radii: { card: '12px', button: '8px', input: '8px' },
      },
      null,
      2
    ),
    toolId: 'tool-design-tokens',
    uploadedBy: 'demo-seed',
  },
  {
    id: 'file-bracket-js',
    fileName: 'scrim-bracket-generator.js',
    extension: 'js',
    mimeType: 'application/javascript',
    sizeBytes: 980,
    sizeLabel: '1.0 KB',
    version: '1.2.0',
    visibility: 'PUBLIC',
    storageType: 'inline_text',
    inlineContent: `/**
 * LALA DIGITAL — Scrim Bracket Pairings Generator v1.2.0
 */
export function generateMatchups(teams) {
  const clean = teams.map((t) => String(t).trim()).filter(Boolean);
  const pairs = [];
  for (let i = 0; i < clean.length; i += 2) {
    pairs.push({
      match: pairs.length + 1,
      teamA: clean[i],
      teamB: clean[i + 1] || 'BYE',
    });
  }
  return pairs;
}
`,
    toolId: 'tool-scrim-planner',
    uploadedBy: 'demo-seed',
  },
];

export const DEMO_TOOLS: Omit<Tool, 'createdAt' | 'updatedAt'>[] = [
  {
    id: 'tool-taskflow-cli',
    name: 'TaskFlow Batch Runner',
    slug: 'taskflow-batch-runner',
    shortDescription:
      'Lightweight Python workspace scanner and structured JSON manifest generator for release packaging.',
    description:
      'TaskFlow Batch Runner inspects local build folders, indexes file artifacts cleanly, and emits deterministic JSON release manifests ready for CI pipelines or digital storefront packaging.',
    features: [
      'Zero external Python dependencies (standard library only)',
      'Deterministic sorted file inventory output',
      'UTC timestamped manifest generation',
      'Clean CLI JSON output for piping into build scripts',
    ],
    installInstructions:
      '1. Download lala-taskflow-runner.py.\n2. Ensure Python 3.9+ is installed.\n3. Run: python3 lala-taskflow-runner.py > manifest.json',
    categoryId: 'cat-automation',
    categoryName: 'Automation Scripts',
    version: '1.4.2',
    releaseDate: '2026-11-18',
    fileSize: '1.4 KB',
    fileFormat: 'PY',
    thumbnailUrl: DEMO_IMAGES.automation,
    screenshots: [DEMO_IMAGES.automation, DEMO_IMAGES.hero],
    downloadFileId: 'file-taskflow-py',
    sourceCodeUrl: '',
    status: 'PUBLIC',
    isPublished: true,
    inStock: true,
    sortOrder: 1,
    downloadCount: 128,
  },
  {
    id: 'tool-hashguard',
    name: 'HashGuard Integrity Verifier',
    slug: 'hashguard-integrity-verifier',
    shortDescription:
      'Streamed SHA-256 checksum verifier to validate archives, APKs, and release downloads before distribution.',
    description:
      'HashGuard Integrity Verifier calculates cryptographic SHA-256 digests using chunked binary reads so even large archives verify quickly without high memory overhead.',
    features: [
      '64 KB chunked streaming for large ZIP and APK packages',
      'Tamper-evident SHA-256 verification output',
      'Cross-platform on Windows, macOS, and Linux',
    ],
    installInstructions:
      '1. Download hashguard-verifier.py.\n2. Execute: python3 hashguard-verifier.py path/to/package.zip\n3. Compare the output digest with your release notes.',
    categoryId: 'cat-security',
    categoryName: 'Security & Audit',
    version: '2.1.0',
    releaseDate: '2026-11-24',
    fileSize: '1.2 KB',
    fileFormat: 'PY',
    thumbnailUrl: DEMO_IMAGES.security,
    screenshots: [DEMO_IMAGES.security],
    downloadFileId: 'file-hashguard-py',
    sourceCodeUrl: '',
    status: 'PUBLIC',
    isPublished: true,
    inStock: true,
    sortOrder: 2,
    downloadCount: 94,
  },
  {
    id: 'tool-design-tokens',
    name: 'Dark Cyber Design Tokens',
    slug: 'dark-cyber-design-tokens',
    shortDescription:
      'Production-ready midnight navy, electric blue, and cyan JSON token pack for Tailwind and CSS systems.',
    description:
      'A disciplined dark-mode color, surface elevation, and spacing token preset engineered for developer dashboards, digital marketplaces, and high-contrast interfaces.',
    features: [
      'WCAG AA contrast-verified surface and text tokens',
      'Compatible with Tailwind CSS v4 and CSS custom properties',
      'Includes radius and surface hierarchy definitions',
    ],
    installInstructions:
      '1. Download dark-cyber-design-tokens.json.\n2. Import tokens into your Tailwind or Style Dictionary pipeline.',
    categoryId: 'cat-web-kits',
    categoryName: 'Web & UI Kits',
    version: '1.0.4',
    releaseDate: '2026-12-01',
    fileSize: '0.9 KB',
    fileFormat: 'JSON',
    thumbnailUrl: DEMO_IMAGES.hero,
    screenshots: [DEMO_IMAGES.hero],
    downloadFileId: 'file-tokens-json',
    sourceCodeUrl: '',
    status: 'PUBLIC',
    isPublished: true,
    inStock: true,
    sortOrder: 3,
    downloadCount: 76,
  },
  {
    id: 'tool-scrim-planner',
    name: 'Scrim Bracket Generator',
    slug: 'scrim-bracket-generator',
    shortDescription:
      'Zero-dependency ES module for seeding competitive Free Fire squad lobbies and round-one pairings.',
    description:
      'Built for tournament organizers and guild captains, Scrim Bracket Generator takes a roster array and generates clean match pairings with automatic BYE handling.',
    features: [
      'Pure ES module compatible with Node.js and browsers',
      'Automatic odd-roster BYE assignment',
      'Whitespace-safe team name normalization',
    ],
    installInstructions:
      '1. Download scrim-bracket-generator.js.\n2. Import generateMatchups(teams) in your Node or browser script.',
    categoryId: 'cat-gaming-utils',
    categoryName: 'Gaming Utilities',
    version: '1.2.0',
    releaseDate: '2026-11-29',
    fileSize: '1.0 KB',
    fileFormat: 'JS',
    thumbnailUrl: DEMO_IMAGES.glory,
    screenshots: [DEMO_IMAGES.glory],
    downloadFileId: 'file-bracket-js',
    sourceCodeUrl: '',
    status: 'PUBLIC',
    isPublished: true,
    inStock: true,
    sortOrder: 4,
    downloadCount: 62,
  },
];

export const DEMO_TOPUP_PRODUCTS: Omit<TopupProduct, 'createdAt' | 'updatedAt'>[] = [
  {
    id: 'ff-115-diamonds',
    name: '115 Diamonds Top-Up',
    productType: 'DIAMOND_TOPUP',
    serviceCategoryId: 'diamond',
    diamondAmount: 115,
    bonusText: 'Fast UID Delivery',
    description: 'Direct Free Fire UID diamond top-up. Verified manually by Admin after payment reference check.',
    price: 95,
    currency: 'BDT',
    imageUrl: DEMO_IMAGES.freefire,
    isEnabled: true,
    inStock: true,
    sortOrder: 1,
  },
  {
    id: 'ff-240-diamonds',
    name: '240 Diamonds Top-Up',
    productType: 'DIAMOND_TOPUP',
    serviceCategoryId: 'diamond',
    diamondAmount: 240,
    bonusText: 'Popular Choice',
    description: 'Standard 240 Diamonds bundle delivered directly to your Free Fire Player UID.',
    price: 185,
    currency: 'BDT',
    imageUrl: DEMO_IMAGES.freefire,
    isEnabled: true,
    inStock: true,
    sortOrder: 2,
  },
  {
    id: 'ff-610-diamonds',
    name: '610 Diamonds Top-Up',
    productType: 'DIAMOND_TOPUP',
    serviceCategoryId: 'diamond',
    diamondAmount: 610,
    bonusText: 'Best Value',
    description: '610 Diamonds package ideal for Elite Pass upgrades, weapon skins, and bundles.',
    price: 465,
    currency: 'BDT',
    imageUrl: DEMO_IMAGES.freefire,
    isEnabled: true,
    inStock: true,
    sortOrder: 3,
  },
  {
    id: 'ff-weekly-membership',
    name: 'Weekly Membership',
    productType: 'WEEKLY_MEMBERSHIP',
    serviceCategoryId: 'diamond',
    diamondAmount: 450,
    bonusText: '7-Day Rewards',
    description: 'Official Free Fire Weekly Membership activation with daily diamond claim perks.',
    price: 165,
    currency: 'BDT',
    imageUrl: DEMO_IMAGES.freefire,
    isEnabled: true,
    inStock: true,
    sortOrder: 4,
  },
  {
    id: 'ff-monthly-membership',
    name: 'Monthly Membership',
    productType: 'MONTHLY_MEMBERSHIP',
    serviceCategoryId: 'diamond',
    diamondAmount: 2600,
    bonusText: '30-Day VIP Perks',
    description: '30-day Free Fire Monthly Membership with instant bonus diamonds and daily rewards.',
    price: 790,
    currency: 'BDT',
    imageUrl: DEMO_IMAGES.freefire,
    isEnabled: true,
    inStock: true,
    sortOrder: 5,
  },
  {
    id: 'ff-level-up-pass',
    name: 'Level Up Pass',
    productType: 'CUSTOM',
    serviceCategoryId: 'level-up',
    diamondAmount: 800,
    bonusText: 'Level Milestone Bonus',
    description: 'Unlock Free Fire Level Up Pass diamond milestones automatically as your account ranks up.',
    price: 190,
    currency: 'BDT',
    imageUrl: DEMO_IMAGES.freefire,
    isEnabled: true,
    inStock: true,
    sortOrder: 6,
  },
];

export const DEMO_GLORY_PACKAGES: Omit<GloryPackage, 'createdAt' | 'updatedAt'>[] = [
  {
    id: 'glory-starter-10k',
    name: 'Starter Guild Glory Boost',
    serviceCategoryId: 'glory-bot',
    gloryTarget: '+10,000 Guild Glory',
    estimatedTime: '12–24 Hours',
    description: 'Scheduled automated lobby sessions to steadily raise guild glory points without disrupting regular squad play.',
    features: [
      'Safe paced glory progression',
      'Guild ID only — no account password required',
      'Progress confirmation on completion',
    ],
    requirements: 'Guild must have at least 1 open member slot during active boost window.',
    price: 250,
    currency: 'BDT',
    imageUrl: DEMO_IMAGES.glory,
    isEnabled: true,
    inStock: true,
    sortOrder: 1,
  },
  {
    id: 'glory-pro-25k',
    name: 'Pro Clan Glory Push',
    serviceCategoryId: 'glory-bot',
    gloryTarget: '+25,000 Guild Glory',
    estimatedTime: '24–48 Hours',
    description: 'High-efficiency guild glory boost designed for Level 4+ clans targeting regional leaderboards and weekly dog tags.',
    features: [
      'Priority bot queue allocation',
      '25,000 guaranteed glory target',
      'Dedicated Admin progress updates via order tracker',
    ],
    requirements: 'Provide valid Guild ID, current Guild Level, and open slot approval.',
    price: 550,
    currency: 'BDT',
    imageUrl: DEMO_IMAGES.glory,
    isEnabled: true,
    inStock: true,
    sortOrder: 2,
  },
  {
    id: 'glory-elite-50k',
    name: 'Elite Tournament Guild Pack',
    serviceCategoryId: 'glory-bot',
    gloryTarget: '+50,000 Guild Glory',
    estimatedTime: '48–72 Hours',
    description: 'Full-scale guild glory fulfillment for competitive clans aiming for maximum tier upgrades and custom room cards.',
    features: [
      'Multi-session automated glory coordination',
      '50,000+ glory milestone completion',
      'Direct Telegram/WhatsApp status coordination',
    ],
    requirements: '2 open guild slots recommended for fastest parallel completion.',
    price: 980,
    currency: 'BDT',
    imageUrl: DEMO_IMAGES.glory,
    isEnabled: true,
    inStock: true,
    sortOrder: 3,
  },
];

export const DEFAULT_SERVICE_CATEGORIES: ServiceCategoryCard[] = [
  {
    id: 'svc-diamond',
    slug: 'diamond',
    title: 'Diamond Top-Up',
    subtitle: 'Instant UID diamonds, Weekly & Monthly membership passes.',
    categoryLabel: 'UID Delivery',
    fromPriceText: '',
    badgeText: '',
    imageUrl: CARD_BANNER_IMAGES.diamondTopup,
    buttonText: 'View Packages',
    detailsLink: '/gaming-store?service=diamond',
    kind: 'topup',
    accent: 'green',
    sortOrder: 1,
    isPublished: true,
    inStock: true,
  },
  {
    id: 'svc-level-up',
    slug: 'level-up',
    title: 'Level Up Pass',
    subtitle: 'Unlock rank milestone diamond rewards for your account.',
    categoryLabel: 'Rank Rewards',
    fromPriceText: '',
    badgeText: '',
    imageUrl: CARD_BANNER_IMAGES.levelUpPass,
    buttonText: 'View Packages',
    detailsLink: '/gaming-store?service=level-up',
    kind: 'topup',
    accent: 'blue',
    sortOrder: 2,
    isPublished: true,
    inStock: true,
  },
  {
    id: 'svc-glory-bot',
    slug: 'glory-bot',
    title: 'Glory Bot',
    subtitle: 'Automated guild glory progression packages via Guild ID.',
    categoryLabel: 'Guild Queue',
    fromPriceText: '',
    badgeText: '',
    imageUrl: CARD_BANNER_IMAGES.gloryBot,
    buttonText: 'View Packages',
    detailsLink: '/gaming-store?service=glory-bot',
    kind: 'glory',
    accent: 'blue',
    sortOrder: 3,
    isPublished: true,
    inStock: true,
  },
];

export const DEFAULT_BANNER_SLIDES: BannerSlideItem[] = [
  {
    id: 'banner-home-1',
    mediaType: 'image',
    image: CARD_BANNER_IMAGES.hero,
    title: 'Digital Tools & Utilities',
    subtitle: 'Clean automation scripts, integrity tools, and creator kits ready to download.',
    link: '/tools/tool-taskflow-cli',
    buttonText: 'Explore Tools',
    page: 'home',
    active: true,
    sortOrder: 1,
  },
  {
    id: 'banner-home-2',
    mediaType: 'image',
    image: CARD_BANNER_IMAGES.diamondTopup,
    title: 'Instant Free Fire Top-Up',
    subtitle: 'Fast UID diamonds, Weekly & Monthly Memberships, and Level Up Pass.',
    link: '/gaming-store?service=diamond',
    buttonText: 'View Packages',
    page: 'home',
    active: true,
    sortOrder: 2,
  },
  {
    id: 'banner-home-3',
    mediaType: 'image',
    image: CARD_BANNER_IMAGES.gloryBot,
    title: 'Guild Glory Bot Packages',
    subtitle: 'Automated clan glory progression using only your Guild ID—safe and tracked.',
    link: '/gaming-store?service=glory-bot',
    buttonText: 'Open Glory Bot',
    page: 'home',
    active: true,
    sortOrder: 3,
  },
  {
    id: 'banner-svc-1',
    mediaType: 'image',
    image: CARD_BANNER_IMAGES.diamondTopup,
    title: 'Diamond Top-Up & Memberships',
    subtitle: 'Instant UID delivery for diamond bundles, Weekly, and Monthly passes.',
    link: '/gaming-store?service=diamond',
    buttonText: 'View Diamonds',
    page: 'services',
    active: true,
    sortOrder: 4,
  },
  {
    id: 'banner-svc-2',
    mediaType: 'image',
    image: CARD_BANNER_IMAGES.levelUpPass,
    title: 'Level Up Milestone Pass',
    subtitle: 'Unlock rank-based bonus diamond rewards directly on your player UID.',
    link: '/gaming-store?service=level-up',
    buttonText: 'Level Up Pass',
    page: 'services',
    active: true,
    sortOrder: 5,
  },
  {
    id: 'banner-svc-3',
    mediaType: 'image',
    image: CARD_BANNER_IMAGES.gloryBot,
    title: 'Automated Guild Glory Bot',
    subtitle: 'Scheduled +10,000 to +50,000 Guild Glory packs with live status lookup.',
    link: '/gaming-store?service=glory-bot',
    buttonText: 'Glory Packages',
    page: 'services',
    active: true,
    sortOrder: 6,
  },
];
