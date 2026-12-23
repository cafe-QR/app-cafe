import { Timestamp } from 'firebase/firestore';
import cafeHeroCounterImg from './assets/images/cafe_hero_counter_1797943816851.jpg';
import cafeMenuCoffeeImg from './assets/images/cafe_menu_coffee_1797943818413.jpg';
import cafeMenuFoodImg from './assets/images/cafe_menu_food_1797943816751.jpg';
import menuColdCoffeeImg from './assets/images/menu_cold_coffee_1798014955492.jpg';
import menuPizzaImg from './assets/images/menu_margherita_pizza_1798014957148.jpg';
import menuBurgerImg from './assets/images/menu_veg_burger_1798014953639.jpg';
import menuFriesImg from './assets/images/menu_periperi_fries_1798014957542.jpg';
import menuDessertImg from './assets/images/menu_choco_lava_cake_1798014957740.jpg';
import menuBakeryImg from './assets/images/menu_bakery_croissant_1798014957587.jpg';

export const HERO_IMAGE_URL = cafeHeroCounterImg;
export const COFFEE_IMAGE_URL = cafeMenuCoffeeImg;
export const FOOD_IMAGE_URL = cafeMenuFoodImg;

export const APP_NAME = 'Cafe-QR';
export const APP_VERSION = 'v2.4.1';
export const ADMIN_EMAIL = 'codingandstuff235@gmail.com';
export const OWNER_ADMIN_UID = 'pj1HWy6FuYPlP4AZPzOVlT3lFnO2';
export const PLATFORM_UPI_ID = '8319070231@fam';
export const PLATFORM_UPI_NAME = 'Cafe-QR';

export type ThemeId = 'caramel' | 'forest' | 'amber' | 'slate' | 'charcoal';

export interface ThemePreset {
  id: ThemeId;
  name: string;
  accent: string;
  hover: string;
  soft: string;
  text: string;
}

export const THEME_PRESETS: ThemePreset[] = [
  { id: 'caramel', name: 'Roasted Caramel', accent: '#C8641F', hover: '#A95216', soft: '#FBEFE5', text: '#8F420F' },
  { id: 'forest', name: 'Forest Green', accent: '#1F5C41', hover: '#164530', soft: '#EAF3EE', text: '#164530' },
  { id: 'amber', name: 'Golden Amber', accent: '#D48A1E', hover: '#B37215', soft: '#FDF4E3', text: '#8E580C' },
  { id: 'slate', name: 'Coastal Slate', accent: '#4C7394', hover: '#3C5C77', soft: '#EDF2F7', text: '#2D4A63' },
  { id: 'charcoal', name: 'Espresso Dark', accent: '#2E2520', hover: '#1C1613', soft: '#EFECE9', text: '#241B17' },
];

export function applyThemePreset(id: ThemeId | string | undefined): void {
  const preset = THEME_PRESETS.find((t) => t.id === id) || THEME_PRESETS[0];
  const root = document.documentElement;
  root.style.setProperty('--accent', preset.accent);
  root.style.setProperty('--accent-hover', preset.hover);
  root.style.setProperty('--accent-soft', preset.soft);
  root.style.setProperty('--accent-text', preset.text);
}

export type SubscriptionPlanId = 'none' | 'standard_2000' | 'growth_2500' | 'pro_3000';
export type PaidPlanId = Exclude<SubscriptionPlanId, 'none'>;
export type SubscriptionStatus = 'unpaid' | 'active' | 'expired';

export interface PlanDefinition {
  id: PaidPlanId;
  name: string;
  price: number;
  audience: string;
  description: string;
  features: string[];
  recommended?: boolean;
}

export const YEARLY_PLANS: PlanDefinition[] = [
  {
    id: 'standard_2000',
    name: 'Standard',
    price: 2000,
    audience: 'For single-counter cafes',
    description: 'Essential Cafe-QR counter POS with website sync, thermal KOT, and bill printing.',
    features: [
      'Counter POS & live website order feed',
      '58mm & 80mm thermal KOT and GST bill printing',
      'Menu, table layout & inventory tracking',
      'Daily & monthly sales reports with CSV export',
    ],
  },
  {
    id: 'growth_2500',
    name: 'Growth',
    price: 2500,
    audience: 'For busy dine-in & takeaway cafes',
    description: 'Adds custom UPI bill QR printing, customer directory, and priority support.',
    features: [
      'Everything in Standard plan',
      'Print your cafe UPI QR directly on customer bills',
      'CGST/SGST tax summary & customer spend insights',
      'Staff roles & PIN management',
    ],
    recommended: true,
  },
  {
    id: 'pro_3000',
    name: 'Pro',
    price: 3000,
    audience: 'For high-volume cafes & lounges',
    description: 'Complete annual Cafe-QR counter app and website connection suite.',
    features: [
      'Everything in Growth plan',
      'Custom website domain & QR flow sync',
      'Custom receipt footer & GSTIN billing header',
      'Direct WhatsApp/call onboarding support',
    ],
  },
];

export function getPlanById(id: SubscriptionPlanId): PlanDefinition | undefined {
  return YEARLY_PLANS.find((p) => p.id === id);
}

export interface Cafe {
  id: string;
  ownerId: string;
  name: string;
  tagline: string;
  address: string;
  phone: string;
  gstRate: number;
  acceptingOrders: boolean;
  subscriptionStatus: SubscriptionStatus;
  subscriptionPlan: SubscriptionPlanId;
  subscriptionExpiresAt: Timestamp;
  nextOrderNumber: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface CafePrivate {
  ownerId: string;
  ownerEmail: string;
  gstNumber: string;
  cafeUpiId: string;
  printerWidth: '58mm' | '80mm';
  billFooterNote: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface CafeAppSettings {
  ownerId: string;
  themeColor: ThemeId;
  websiteUrl: string;
  websiteSyncEnabled: boolean;
  websiteSyncMenu?: boolean;
  websiteSyncOrders?: boolean;
  websiteSyncQr?: boolean;
  lastSyncStatus?: string;
  printerName?: string;
  printerConnected?: boolean;
  updatedAt: Timestamp;
}

export interface InventoryItem {
  id: string;
  ownerId: string;
  name: string;
  unit: string;
  stock: number;
  minStock: number;
  costPerUnit?: number;
  updatedAt: Timestamp;
}

export interface CafeTable {
  id: string;
  ownerId: string;
  label: string;
  seats: number;
  status: 'available' | 'occupied' | 'reserved';
  zone?: string;
  updatedAt: Timestamp;
}

export interface StaffMember {
  id: string;
  ownerId: string;
  name: string;
  role: 'manager' | 'cashier' | 'kitchen' | 'server';
  pin: string;
  active: boolean;
  updatedAt: Timestamp;
}

export interface MenuItem {
  id: string;
  ownerId: string;
  name: string;
  category: string;
  description: string;
  price: number;
  isVeg: boolean;
  available: boolean;
  imageUrl?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface OrderItem {
  itemId?: string;
  name: string;
  qty: number;
  price: number;
  notes?: string;
}

export type OrderSource = 'website' | 'pos';
export type OrderType = 'dine_in' | 'takeaway' | 'delivery';
export type OrderStatus = 'new' | 'preparing' | 'ready' | 'completed' | 'cancelled';
export type PaymentMode = 'upi' | 'cash' | 'card' | 'pending';
export type PaymentStatus = 'unpaid' | 'paid';

export interface CafeOrder {
  id: string;
  cafeId: string;
  ownerId: string;
  orderNumber: number;
  source: OrderSource;
  orderType: OrderType;
  tableOrRef: string;
  customerName: string;
  customerPhone: string;
  notes: string;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  gstRate: number;
  gstAmount: number;
  total: number;
  status: OrderStatus;
  paymentMode: PaymentMode;
  paymentStatus: PaymentStatus;
  kotPrinted: boolean;
  billPrinted: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface HeldOrder {
  id: string;
  createdAt: string;
  orderType: OrderType;
  tableOrRef: string;
  customerName: string;
  customerPhone: string;
  notes: string;
  discount: string;
  paymentMode: PaymentMode;
  cart: Record<string, number>;
  itemCount: number;
  total: number;
}

export type PaymentRequestStatus = 'pending' | 'approved' | 'rejected';

export interface PaymentRequest {
  id: string;
  cafeId: string;
  cafeName: string;
  ownerId: string;
  ownerEmail: string;
  plan: PaidPlanId;
  amount: number;
  upiRecipient: string;
  utr: string;
  payerNote: string;
  status: PaymentRequestStatus;
  reviewNote: string;
  reviewedBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface AppRelease {
  apkUrl: string;
  version: string;
  fileSize: string;
  releaseNotes: string;
  updatedBy: string;
  updatedAt?: Timestamp;
}

export function roundMoney(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function isValidFirestoreId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{1,128}$/.test(id);
}

export function slugifyCafeId(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base || 'cafe'}-${suffix}`;
}

export function isSubscriptionActive(cafe: Cafe | null): boolean {
  if (!cafe) return false;
  if (cafe.subscriptionStatus !== 'active') return false;
  const expiresMs = cafe.subscriptionExpiresAt?.toMillis?.() ?? 0;
  return expiresMs > Date.now();
}

export function getDaysRemaining(cafe: Cafe | null): number {
  if (!cafe) return 0;
  const expiresMs = cafe.subscriptionExpiresAt?.toMillis?.() ?? 0;
  const diff = expiresMs - Date.now();
  return diff > 0 ? Math.ceil(diff / (1000 * 60 * 60 * 24)) : 0;
}

export function formatINR(amount: number): string {
  const clean = roundMoney(Number.isFinite(amount) ? amount : 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: clean % 1 === 0 ? 0 : 2,
  }).format(clean);
}

export function formatDateShort(ts?: Timestamp | null): string {
  if (!ts?.toDate) return '—';
  return ts.toDate().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(ts?: Timestamp | null): string {
  if (!ts?.toDate) return 'Just now';
  return ts.toDate().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatTimeAgo(ts?: Timestamp | null): string {
  if (!ts?.toMillis) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts.toMillis()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export function buildUpiUri(params: {
  pa: string;
  pn: string;
  am: number;
  tn: string;
}): string {
  const cleanAmt = roundMoney(params.am);
  const q = new URLSearchParams({
    pa: params.pa,
    pn: params.pn.slice(0, 40),
    am: String(cleanAmt),
    cu: 'INR',
    tn: params.tn.slice(0, 60),
  });
  return `upi://pay?${q.toString()}`;
}

export function isValidWebsiteUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(candidate);
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && parsed.hostname.includes('.');
  } catch {
    return false;
  }
}

export function normalizeWebsiteUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed.replace(/\/+$/, '') : `https://${trimmed.replace(/\/+$/, '')}`;
}

export function sanitizeCsvCell(value: string | number | boolean): string {
  const str = String(value ?? '');
  const trimmed = str.replace(/"/g, '""');
  const needsGuard = /^[=+\-@\t\r]/.test(trimmed);
  return `"${needsGuard ? "'" + trimmed : trimmed}"`;
}

export function getSafeOrderTypeLabel(type: OrderType): string {
  switch (type) {
    case 'dine_in':
      return 'Dine-In';
    case 'takeaway':
      return 'Takeaway';
    case 'delivery':
      return 'Delivery';
  }
}

export function getSafeStatusLabel(status: OrderStatus): string {
  switch (status) {
    case 'new':
      return 'New';
    case 'preparing':
      return 'Preparing';
    case 'ready':
      return 'Ready';
    case 'completed':
      return 'Completed';
    case 'cancelled':
      return 'Cancelled';
  }
}

export function isSafeImageUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (trimmed.length > 180000) return false;
  if (/^https:\/\/[^\s]+$/i.test(trimmed)) return true;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) return true;
  return false;
}

export function isValidHttpsApkUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 500) return false;
  if (!/^https:\/\/[^\s]+$/i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && parsed.hostname.includes('.');
  } catch {
    return false;
  }
}

export async function compressMenuImage(file: File): Promise<string> {
  if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Please upload a JPG, PNG, or WebP image.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Image file must be under 10 MB.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid image file.'));
    el.src = dataUrl;
  });

  const maxW = 520;
  const maxH = 390;
  let { width, height } = img;
  if (width > maxW || height > maxH) {
    const ratio = Math.min(maxW / width, maxH / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image processing is not supported on this device.');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let quality = 0.78;
  let out = canvas.toDataURL('image/jpeg', quality);
  while (out.length > 165000 && quality > 0.35) {
    quality -= 0.1;
    out = canvas.toDataURL('image/jpeg', quality);
  }
  if (out.length > 178000) {
    const small = document.createElement('canvas');
    small.width = Math.max(1, Math.round(width * 0.7));
    small.height = Math.max(1, Math.round(height * 0.7));
    const sctx = small.getContext('2d');
    if (sctx) {
      sctx.fillStyle = '#FFFFFF';
      sctx.fillRect(0, 0, small.width, small.height);
      sctx.drawImage(canvas, 0, 0, small.width, small.height);
      out = small.toDataURL('image/jpeg', 0.65);
    }
  }
  if (out.length > 180000) {
    throw new Error('Image is still too large after compression. Try a simpler photo.');
  }
  return out;
}

export function getMenuPhoto(item: Pick<MenuItem, 'name' | 'category' | 'imageUrl'>): string {
  if (isSafeImageUrl(item.imageUrl)) {
    return item.imageUrl!.trim();
  }
  const name = item.name.toLowerCase();
  const cat = item.category.toLowerCase();
  const text = `${cat} ${name}`;

  if (
    name.includes('cold coffee') ||
    name.includes('frappe') ||
    name.includes('iced') ||
    name.includes('shake') ||
    name.includes('smoothie') ||
    name.includes('mojito') ||
    name.includes('cooler') ||
    name.includes('oreo') ||
    cat.includes('shake') ||
    cat.includes('cold drink')
  ) {
    return menuColdCoffeeImg;
  }

  if (text.includes('pizza') || text.includes('margherita') || text.includes('farmhouse') || text.includes('pepperoni')) {
    return menuPizzaImg;
  }

  if (text.includes('burger') || text.includes('patty') || text.includes('slider')) {
    return menuBurgerImg;
  }

  if (
    name.includes('fries') ||
    name.includes('peri peri') ||
    name.includes('wedges') ||
    name.includes('nachos') ||
    name.includes('nugget') ||
    cat.includes('snack')
  ) {
    return menuFriesImg;
  }

  if (
    name.includes('lava') ||
    name.includes('cake') ||
    name.includes('brownie') ||
    name.includes('muffin') ||
    name.includes('cookie') ||
    name.includes('tiramisu') ||
    name.includes('cheesecake') ||
    name.includes('pastry') ||
    cat.includes('dessert')
  ) {
    return menuDessertImg;
  }

  if (
    name.includes('croissant') ||
    name.includes('bagel') ||
    name.includes('danish') ||
    name.includes('puff') ||
    cat.includes('bakery')
  ) {
    return menuBakeryImg;
  }

  if (
    text.includes('coffee') ||
    text.includes('flat white') ||
    text.includes('latte') ||
    text.includes('cappuccino') ||
    text.includes('espresso') ||
    text.includes('americano') ||
    text.includes('mocha') ||
    text.includes('macchiato') ||
    text.includes('brew') ||
    text.includes('tea') ||
    text.includes('chai') ||
    text.includes('drink') ||
    text.includes('beverage')
  ) {
    return cafeMenuCoffeeImg;
  }

  return cafeMenuFoodImg;
}
