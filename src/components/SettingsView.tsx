import React, { useEffect, useRef, useState } from 'react';
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import QRCode from 'qrcode';
import {
  ArrowLeftRight,
  ChevronRight,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Globe,
  HelpCircle,
  Info,
  LayoutGrid,
  Palette,
  Plus,
  Printer,
  QrCode,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  APP_NAME,
  APP_VERSION,
  AppRelease,
  applyThemePreset,
  Cafe,
  CafeAppSettings,
  CafePrivate,
  formatDateShort,
  isValidHttpsApkUrl,
  isValidWebsiteUrl,
  normalizeWebsiteUrl,
  StaffMember,
  THEME_PRESETS,
  ThemeId,
} from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface Props {
  cafe: Cafe;
  cafePrivate: CafePrivate | null;
  appSettings: CafeAppSettings | null;
  staff: StaffMember[];
  activeTheme: ThemeId;
  onChangeTheme: (theme: ThemeId) => void;
  onNavigateTab: (tab: 'menu' | 'tables' | 'subscription') => void;
  onSignOut: () => void;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'warning') => void;
}

type ModalId = 'none' | 'profile' | 'website' | 'qr' | 'printer' | 'staff' | 'apk' | 'help' | 'about';

export const SettingsView: React.FC<Props> = ({
  cafe,
  cafePrivate,
  appSettings,
  staff,
  activeTheme,
  onChangeTheme,
  onNavigateTab,
  onSignOut,
  onNotify,
}) => {
  const [modal, setModal] = useState<ModalId>('none');

  // Profile fields
  const [name, setName] = useState(cafe.name);
  const [tagline, setTagline] = useState(cafe.tagline);
  const [address, setAddress] = useState(cafe.address);
  const [phone, setPhone] = useState(cafe.phone);
  const [gstRate, setGstRate] = useState(String(cafe.gstRate));
  const [acceptingOrders, setAcceptingOrders] = useState(cafe.acceptingOrders);

  // Printer & Private bill fields
  const [gstNumber, setGstNumber] = useState(cafePrivate?.gstNumber || '');
  const [cafeUpiId, setCafeUpiId] = useState(cafePrivate?.cafeUpiId || '');
  const [printerWidth, setPrinterWidth] = useState<'58mm' | '80mm'>(cafePrivate?.printerWidth || '80mm');
  const [billFooterNote, setBillFooterNote] = useState(
    cafePrivate?.billFooterNote || 'Thank you for visiting!'
  );
  const [printerName, setPrinterName] = useState(appSettings?.printerName || 'Thermal Printer');
  const [printerConnected, setPrinterConnected] = useState(appSettings?.printerConnected ?? true);

  // Website Sync fields
  const [websiteUrl, setWebsiteUrl] = useState(appSettings?.websiteUrl || '');
  const [websiteSyncEnabled, setWebsiteSyncEnabled] = useState(appSettings?.websiteSyncEnabled ?? true);
  const [websiteSyncMenu, setWebsiteSyncMenu] = useState(appSettings?.websiteSyncMenu ?? true);
  const [websiteSyncOrders, setWebsiteSyncOrders] = useState(appSettings?.websiteSyncOrders ?? true);
  const [websiteSyncQr, setWebsiteSyncQr] = useState(appSettings?.websiteSyncQr ?? true);
  const [syncStatusMsg, setSyncStatusMsg] = useState(appSettings?.lastSyncStatus || '');
  const [testingSync, setTestingSync] = useState(false);

  // Staff fields
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState<StaffMember['role']>('cashier');
  const [staffPin, setStaffPin] = useState('');

  // QR Canvas
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [qrTableTag, setQrTableTag] = useState('');
  const [saving, setSaving] = useState(false);

  // Android APK release (Admin-managed)
  const [apkRelease, setApkRelease] = useState<AppRelease | null>(null);
  const [apkLoading, setApkLoading] = useState(true);

  useEffect(() => {
    setName(cafe.name);
    setTagline(cafe.tagline);
    setAddress(cafe.address);
    setPhone(cafe.phone);
    setGstRate(String(cafe.gstRate));
    setAcceptingOrders(cafe.acceptingOrders);
  }, [cafe]);

  useEffect(() => {
    if (!cafePrivate) return;
    setGstNumber(cafePrivate.gstNumber || '');
    setCafeUpiId(cafePrivate.cafeUpiId || '');
    setPrinterWidth(cafePrivate.printerWidth || '80mm');
    setBillFooterNote(cafePrivate.billFooterNote || 'Thank you for visiting!');
  }, [cafePrivate]);

  useEffect(() => {
    if (!appSettings) return;
    setWebsiteUrl(appSettings.websiteUrl || '');
    setWebsiteSyncEnabled(appSettings.websiteSyncEnabled ?? true);
    setWebsiteSyncMenu(appSettings.websiteSyncMenu ?? true);
    setWebsiteSyncOrders(appSettings.websiteSyncOrders ?? true);
    setWebsiteSyncQr(appSettings.websiteSyncQr ?? true);
    setSyncStatusMsg(appSettings.lastSyncStatus || '');
    if (appSettings.printerName) setPrinterName(appSettings.printerName);
    if (typeof appSettings.printerConnected === 'boolean') {
      setPrinterConnected(appSettings.printerConnected);
    }
  }, [appSettings]);

  useEffect(() => {
    let active = true;
    const loadApkRelease = async () => {
      try {
        const snap = await getDoc(doc(db, 'meta', 'app_release'));
        if (!active) return;
        setApkRelease(snap.exists() ? (snap.data() as AppRelease) : null);
      } catch (err) {
        if (active) handleFirestoreError(err, OperationType.GET, 'meta/app_release');
      } finally {
        if (active) setApkLoading(false);
      }
    };
    void loadApkRelease();
    return () => {
      active = false;
    };
  }, []);

  const builtinOrderUrl = `${window.location.origin}/?order=${encodeURIComponent(cafe.id)}`;
  const activeWebsiteDomain =
    websiteUrl.trim() && isValidWebsiteUrl(websiteUrl)
      ? normalizeWebsiteUrl(websiteUrl)
      : builtinOrderUrl;
  const qrTargetUrl = qrTableTag.trim()
    ? `${activeWebsiteDomain}${activeWebsiteDomain.includes('?') ? '&' : '?'}table=${encodeURIComponent(qrTableTag.trim())}`
    : activeWebsiteDomain;

  const iframeSnippet = `<iframe src="${builtinOrderUrl}" width="100%" height="760" style="border:0;border-radius:12px;" title="${cafe.name.replace(/"/g, '')} Online Ordering"></iframe>`;

  useEffect(() => {
    if (modal !== 'qr' || !qrCanvasRef.current) return;
    void QRCode.toCanvas(qrCanvasRef.current, qrTargetUrl, {
      width: 210,
      margin: 2,
      color: { dark: '#2B1810', light: '#FFFFFF' },
    });
  }, [modal, qrTargetUrl]);

  const displayHost = (() => {
    try {
      return new URL(activeWebsiteDomain).hostname;
    } catch {
      return cafe.id;
    }
  })();

  const persistAppSettings = async (patch: Partial<CafeAppSettings>) => {
    const ref = doc(db, 'cafes', cafe.id, 'settings', 'preferences');
    const payload = {
      ownerId: cafe.ownerId,
      themeColor: patch.themeColor ?? activeTheme,
      websiteUrl: (patch.websiteUrl ?? websiteUrl).trim().slice(0, 200),
      websiteSyncEnabled: patch.websiteSyncEnabled ?? websiteSyncEnabled,
      websiteSyncMenu: patch.websiteSyncMenu ?? websiteSyncMenu,
      websiteSyncOrders: patch.websiteSyncOrders ?? websiteSyncOrders,
      websiteSyncQr: patch.websiteSyncQr ?? websiteSyncQr,
      lastSyncStatus: (patch.lastSyncStatus ?? syncStatusMsg).slice(0, 120),
      printerName: (patch.printerName ?? printerName).slice(0, 80),
      printerConnected: patch.printerConnected ?? printerConnected,
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
  };

  const handleSelectTheme = async (theme: ThemeId) => {
    applyThemePreset(theme);
    onChangeTheme(theme);
    try {
      await persistAppSettings({ themeColor: theme });
      const presetName = THEME_PRESETS.find((t) => t.id === theme)?.name || theme;
      onNotify(`Theme set to ${presetName}`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cafes/${cafe.id}/settings/preferences`);
    }
  };

  const handleToggleWebsiteSync = async () => {
    const next = !websiteSyncEnabled;
    setWebsiteSyncEnabled(next);
    try {
      await persistAppSettings({
        websiteSyncEnabled: next,
        lastSyncStatus: next ? 'Order sync enabled' : 'Order sync paused',
      });
      onNotify(next ? 'Website sync enabled' : 'Website sync paused', next ? 'success' : 'warning');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cafes/${cafe.id}/settings/preferences`);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateDoc(doc(db, 'cafes', cafe.id), {
        name: name.trim().slice(0, 80) || cafe.name,
        tagline: tagline.trim().slice(0, 140),
        address: address.trim().slice(0, 200),
        phone: phone.trim().slice(0, 24),
        gstRate: Math.max(0, Math.min(28, Number(gstRate) || 0)),
        acceptingOrders,
        updatedAt: serverTimestamp(),
      });
      onNotify('Profile saved', 'success');
      setModal('none');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `cafes/${cafe.id}`);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveWebsiteSync = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = websiteUrl.trim();
    if (trimmed && !isValidWebsiteUrl(trimmed)) {
      onNotify('Enter a valid website URL (e.g. https://yourcafe.com)', 'warning');
      return;
    }
    const normalized = trimmed ? normalizeWebsiteUrl(trimmed) : '';
    setSaving(true);
    setTestingSync(true);
    try {
      let statusText = 'Using built-in Cafe-QR ordering link (live)';
      if (normalized) {
        const host = new URL(normalized).hostname;
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 4500);
        try {
          await fetch(normalized, { mode: 'no-cors', signal: controller.signal });
          statusText = `Saved ${host} · Site responded (embed snippet to sync orders)`;
        } catch {
          statusText = `Saved ${host} · Could not reach domain from this browser`;
        } finally {
          window.clearTimeout(timer);
        }
      }
      setWebsiteUrl(normalized);
      setSyncStatusMsg(statusText);
      await persistAppSettings({
        websiteUrl: normalized,
        websiteSyncEnabled,
        websiteSyncMenu,
        websiteSyncOrders,
        websiteSyncQr,
        lastSyncStatus: statusText,
      });
      onNotify(normalized ? 'Website URL saved' : 'Using built-in order link', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cafes/${cafe.id}/settings/preferences`);
    } finally {
      setSaving(false);
      setTestingSync(false);
    }
  };

  const handleSavePrinter = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const privateRef = doc(db, 'cafes', cafe.id, 'private', 'config');
      if (cafePrivate) {
        await updateDoc(privateRef, {
          gstNumber: gstNumber.trim().slice(0, 24),
          cafeUpiId: cafeUpiId.trim().slice(0, 80),
          printerWidth,
          billFooterNote: billFooterNote.trim().slice(0, 120),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(privateRef, {
          ownerId: cafe.ownerId,
          ownerEmail: '',
          gstNumber: gstNumber.trim().slice(0, 24),
          cafeUpiId: cafeUpiId.trim().slice(0, 80),
          printerWidth,
          billFooterNote: billFooterNote.trim().slice(0, 120),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await persistAppSettings({ printerName, printerConnected });
      onNotify('Printer settings saved', 'success');
      setModal('none');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cafes/${cafe.id}/private/config`);
    } finally {
      setSaving(false);
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffName.trim() || !/^\d{4,8}$/.test(staffPin.trim())) {
      onNotify('Enter staff name and a 4–8 digit PIN', 'warning');
      return;
    }
    const id = `stf-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    try {
      await setDoc(doc(db, 'cafes', cafe.id, 'staff', id), {
        ownerId: cafe.ownerId,
        name: staffName.trim().slice(0, 60),
        role: staffRole,
        pin: staffPin.trim(),
        active: true,
        updatedAt: serverTimestamp(),
      });
      setStaffName('');
      setStaffPin('');
      onNotify(`Added ${staffName.trim()}`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `cafes/${cafe.id}/staff/${id}`);
    }
  };

  const handleDeleteStaff = async (member: StaffMember) => {
    try {
      await deleteDoc(doc(db, 'cafes', cafe.id, 'staff', member.id));
      onNotify(`Removed ${member.name}`, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `cafes/${cafe.id}/staff/${member.id}`);
    }
  };

  const handleDownloadQr = () => {
    if (!qrCanvasRef.current) return;
    const link = document.createElement('a');
    link.download = `${cafe.id}-qr${qrTableTag ? `-${qrTableTag}` : ''}.png`;
    link.href = qrCanvasRef.current.toDataURL('image/png');
    link.click();
    onNotify('QR PNG downloaded', 'success');
  };

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify(`${label} copied`, 'success');
    } catch {
      onNotify('Could not copy automatically', 'warning');
    }
  };

  return (
    <div className="space-y-5 max-w-3xl mx-auto min-w-0">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#241610]">Settings</h1>
        <p className="text-sm text-[#6E584B] mt-0.5">
          Store profile, website connection, QR codes, printer, and staff.
        </p>
      </div>

      {/* Cafe Profile Card */}
      <section className="bg-white border border-[#E4D9CB] rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-xl bg-[#2B1810] text-white flex items-center justify-center font-display font-bold text-base shrink-0">
            {cafe.name.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="font-display text-base font-bold text-[#241610] truncate">
                {cafe.name}
              </h2>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-semibold shrink-0 ${
                  cafe.acceptingOrders
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-amber-50 text-amber-800'
                }`}
              >
                {cafe.acceptingOrders ? 'Open' : 'Paused'}
              </span>
            </div>
            <p className="text-xs text-[#6E584B] truncate">
              {cafe.address || 'No address added yet'}
            </p>
            <p className="mt-0.5 text-xs text-[#5A473C] flex items-center gap-1 min-w-0">
              <Globe className="w-3 h-3 shrink-0 text-[#8C7567]" />
              <span className="truncate">{displayHost}</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setModal('profile')}
          className="inline-flex items-center justify-center gap-1 px-3.5 min-h-[38px] rounded-lg border border-[#DCD0C0] bg-[#FAF5EE] text-xs font-semibold text-[#241610] hover:bg-[#F1E8DB] whitespace-nowrap shrink-0"
        >
          <span>Edit Profile</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </section>

      {/* CUSTOMISATION */}
      <section className="space-y-1.5">
        <h3 className="px-1 text-[11px] font-semibold uppercase tracking-wider text-[#8C7567]">
          Customisation
        </h3>
        <div className="bg-white border border-[#E4D9CB] rounded-xl divide-y divide-[#F1E9DF] overflow-hidden">
          <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-lg bg-[#F5EDE3] text-[#2B1810] flex items-center justify-center shrink-0">
                <Palette className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#241610]">Theme Colour</p>
                <p className="text-xs text-[#6E584B] truncate">Accent colour for buttons and cart</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 pl-12 sm:pl-0">
              {THEME_PRESETS.map((preset) => {
                const active = activeTheme === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.name}
                    aria-label={`Set theme to ${preset.name}`}
                    onClick={() => void handleSelectTheme(preset.id)}
                    style={{ backgroundColor: preset.accent }}
                    className={`w-6 h-6 rounded-full transition-transform hover:scale-110 ${
                      active ? 'ring-2 ring-offset-2 ring-[#2B1810]' : ''
                    }`}
                  />
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('menu')}
            className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-[#FCF9F5] transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <span className="w-9 h-9 rounded-lg bg-[#F5EDE3] text-[#2B1810] flex items-center justify-center shrink-0">
                <SlidersHorizontal className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#241610]">Menu &amp; Photos</p>
                <p className="text-xs text-[#6E584B] truncate">Items, prices, dish uploads &amp; stock</p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#A08B7D] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('tables')}
            className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-[#FCF9F5] transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <span className="w-9 h-9 rounded-lg bg-[#F5EDE3] text-[#2B1810] flex items-center justify-center shrink-0">
                <LayoutGrid className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#241610]">Table Layout</p>
                <p className="text-xs text-[#6E584B] truncate">Zones, seats &amp; live table status</p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#A08B7D] shrink-0" />
          </button>
        </div>
      </section>

      {/* STORE SETTINGS */}
      <section className="space-y-1.5">
        <h3 className="px-1 text-[11px] font-semibold uppercase tracking-wider text-[#8C7567]">
          Store Settings
        </h3>
        <div className="bg-white border border-[#E4D9CB] rounded-xl divide-y divide-[#F1E9DF] overflow-hidden">
          {/* Website Sync */}
          <div className="p-4 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setModal('website')}
              className="flex items-center gap-3 text-left min-w-0 flex-1"
            >
              <span className="w-9 h-9 rounded-lg bg-[#F5EDE3] text-[#2B1810] flex items-center justify-center shrink-0">
                <ArrowLeftRight className="w-4 h-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#241610] truncate">Website Connection</p>
                <p className="text-xs text-[#6E584B] truncate">
                  {websiteSyncEnabled ? displayHost : 'Sync paused'}
                </p>
              </div>
            </button>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                role="switch"
                aria-checked={websiteSyncEnabled}
                aria-label="Toggle website sync"
                onClick={() => void handleToggleWebsiteSync()}
                className={`w-10 h-6 rounded-full p-0.5 transition-colors ${
                  websiteSyncEnabled ? 'bg-emerald-600' : 'bg-stone-300'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    websiteSyncEnabled ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={() => setModal('website')}
                aria-label="Open website connection"
                className="p-1 text-[#A08B7D] hover:text-[#241610]"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* QR Code Settings */}
          <button
            type="button"
            onClick={() => setModal('qr')}
            className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-[#FCF9F5] transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <span className="w-9 h-9 rounded-lg bg-[#F5EDE3] text-[#2B1810] flex items-center justify-center shrink-0">
                <QrCode className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#241610] truncate">QR Code Settings</p>
                <p className="text-xs text-[#6E584B] truncate">Table QR for your ordering page</p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#A08B7D] shrink-0" />
          </button>

          {/* Printer Settings */}
          <button
            type="button"
            onClick={() => setModal('printer')}
            className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-[#FCF9F5] transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <span className="w-9 h-9 rounded-lg bg-[#F5EDE3] text-[#2B1810] flex items-center justify-center shrink-0">
                <Printer className="w-4 h-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#241610] truncate">Printer &amp; Bill</p>
                <p className="text-xs text-[#6E584B] truncate">
                  {printerConnected ? `${printerWidth} ready` : 'Offline'} · {printerName}
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#A08B7D] shrink-0" />
          </button>

          {/* Staff Settings */}
          <button
            type="button"
            onClick={() => setModal('staff')}
            className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-[#FCF9F5] transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <span className="w-9 h-9 rounded-lg bg-[#F5EDE3] text-[#2B1810] flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#241610] truncate">Staff &amp; PINs</p>
                <p className="text-xs text-[#6E584B] truncate">Counter roles and access PINs</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-[#6E584B] shrink-0">
              <span>{staff.length}</span>
              <ChevronRight className="w-4 h-4 text-[#A08B7D]" />
            </span>
          </button>

          {/* Android App (APK) */}
          <button
            type="button"
            onClick={() => setModal('apk')}
            className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-[#FCF9F5] transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <span className="w-9 h-9 rounded-lg bg-[#F5EDE3] text-[#2B1810] flex items-center justify-center shrink-0">
                <Smartphone className="w-4 h-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#241610] truncate">Android App (APK)</p>
                <p className="text-xs text-[#6E584B] truncate tabular-nums">
                  {apkLoading
                    ? 'Checking release...'
                    : isValidHttpsApkUrl(apkRelease?.apkUrl)
                    ? `${apkRelease?.version || APP_VERSION} ready · Tablet & POS guide`
                    : 'Setup guide · Link coming soon'}
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#A08B7D] shrink-0" />
          </button>

          {/* Yearly Plan */}
          <button
            type="button"
            onClick={() => onNavigateTab('subscription')}
            className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-[#FCF9F5] transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <span className="w-9 h-9 rounded-lg bg-[#F5EDE3] text-[#2B1810] flex items-center justify-center shrink-0">
                <CreditCard className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#241610] truncate">Subscription &amp; UPI</p>
                <p className="text-xs text-[#6E584B] truncate">Annual license (₹2,000–₹3,000)</p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#A08B7D] shrink-0" />
          </button>
        </div>
      </section>

      {/* INFO */}
      <section className="space-y-1.5">
        <h3 className="px-1 text-[11px] font-semibold uppercase tracking-wider text-[#8C7567]">
          Info
        </h3>
        <div className="bg-white border border-[#E4D9CB] rounded-xl divide-y divide-[#F1E9DF] overflow-hidden">
          <button
            type="button"
            onClick={() => setModal('help')}
            className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-[#FCF9F5]"
          >
            <span className="inline-flex items-center gap-3 text-sm font-semibold text-[#241610]">
              <HelpCircle className="w-4 h-4 text-[#6E584B] shrink-0" />
              <span>Help</span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#A08B7D] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setModal('about')}
            className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-[#FCF9F5]"
          >
            <span className="inline-flex items-center gap-3 text-sm font-semibold text-[#241610]">
              <Info className="w-4 h-4 text-[#6E584B] shrink-0" />
              <span>About {APP_NAME}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[#6E584B] shrink-0">
              <span>{APP_VERSION}</span>
              <ChevronRight className="w-4 h-4 text-[#A08B7D]" />
            </span>
          </button>
        </div>
      </section>

      {/* Install & Sign Out */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1 pb-4">
        <div className="sm:min-w-[160px]">
          <PWAInstallButton />
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="px-5 min-h-[42px] rounded-lg border border-[#DCD0C0] bg-white text-sm font-medium text-[#241610] hover:bg-[#FAF5EE]"
        >
          Sign out
        </button>
      </div>

      {/* MODAL: Edit Profile */}
      {modal === 'profile' && (
        <SettingsModal title="Edit Cafe Profile" onClose={() => setModal('none')}>
          <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-3.5">
            <div>
              <label htmlFor="p-name" className="block text-xs font-medium text-[#6E584B]">Cafe Name</label>
              <input id="p-name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full min-h-[40px] rounded-lg border border-[#DCD0C0] px-3 text-sm" />
            </div>
            <div>
              <label htmlFor="p-tag" className="block text-xs font-medium text-[#6E584B]">Tagline</label>
              <input id="p-tag" maxLength={140} value={tagline} onChange={(e) => setTagline(e.target.value)} className="mt-1 w-full min-h-[40px] rounded-lg border border-[#DCD0C0] px-3 text-sm" />
            </div>
            <div>
              <label htmlFor="p-addr" className="block text-xs font-medium text-[#6E584B]">Address (on bills)</label>
              <input id="p-addr" maxLength={200} value={address} onChange={(e) => setAddress(e.target.value)} className="mt-1 w-full min-h-[40px] rounded-lg border border-[#DCD0C0] px-3 text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="p-phone" className="block text-xs font-medium text-[#6E584B]">Phone</label>
                <input id="p-phone" maxLength={24} value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1 w-full min-h-[40px] rounded-lg border border-[#DCD0C0] px-3 text-sm" />
              </div>
              <div>
                <label htmlFor="p-gst" className="block text-xs font-medium text-[#6E584B]">GST Rate</label>
                <select id="p-gst" value={gstRate} onChange={(e) => setGstRate(e.target.value)} className="mt-1 w-full min-h-[40px] rounded-lg border border-[#DCD0C0] bg-white px-3 text-sm">
                  <option value="0">0%</option>
                  <option value="5">5%</option>
                  <option value="12">12%</option>
                  <option value="18">18%</option>
                </select>
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-[#241610] cursor-pointer">
              <input type="checkbox" checked={acceptingOrders} onChange={(e) => setAcceptingOrders(e.target.checked)} className="w-4 h-4 accent-[#2B1810]" />
              <span>Open &amp; accepting website orders</span>
            </label>
            <button type="submit" disabled={saving} className="w-full min-h-[42px] rounded-lg bg-[#2B1810] text-white text-sm font-semibold hover:bg-[#3D2418] disabled:opacity-60">
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        </SettingsModal>
      )}

      {/* MODAL: Website Sync & Embed Kit */}
      {modal === 'website' && (
        <SettingsModal title="Website Connection" onClose={() => setModal('none')}>
          <form onSubmit={(e) => void handleSaveWebsiteSync(e)} className="space-y-4">
            <p className="text-xs text-[#6E584B] leading-relaxed">
              Your built-in ordering link works live right now—orders placed on it appear straight in your <strong>Orders</strong> tab. If you already have your own cafe website, add its URL below and embed or link the ordering page on your site.
            </p>

            {/* Built-in live link */}
            <div className="rounded-lg border border-[#E4D9CB] bg-[#FAF5EE] p-3 space-y-1.5">
              <p className="text-[11px] font-semibold text-[#241610]">1. Live Cafe-QR ordering link (ready now)</p>
              <div className="flex items-center gap-1.5">
                <input
                  readOnly
                  value={builtinOrderUrl}
                  className="flex-1 min-w-0 font-mono text-[11px] bg-white border border-[#DCD0C0] rounded-md px-2 py-1.5 text-[#241610]"
                />
                <button
                  type="button"
                  onClick={() => void handleCopy(builtinOrderUrl, 'Order link')}
                  className="p-2 rounded-md bg-white border border-[#DCD0C0] hover:bg-[#F3ECE2] shrink-0"
                  aria-label="Copy ordering link"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <a
                  href={builtinOrderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 rounded-md bg-white border border-[#DCD0C0] hover:bg-[#F3ECE2] shrink-0"
                  aria-label="Open ordering link"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            {/* Embed snippet for existing website */}
            <div className="rounded-lg border border-[#E4D9CB] p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold text-[#241610]">2. Embed on your own website</p>
                <button
                  type="button"
                  onClick={() => void handleCopy(iframeSnippet, 'Embed code')}
                  className="text-[11px] font-semibold text-[var(--accent-text)] hover:underline shrink-0"
                >
                  Copy HTML
                </button>
              </div>
              <pre className="text-[10px] font-mono bg-[#FAF5EE] rounded-md p-2 text-[#4A382E] overflow-x-auto whitespace-pre-wrap break-all">
                {iframeSnippet}
              </pre>
            </div>

            {/* Custom Domain input */}
            <div>
              <label htmlFor="w-url" className="block text-xs font-medium text-[#6E584B]">
                3. Your custom website domain (used for QR labels)
              </label>
              <input
                id="w-url"
                type="text"
                maxLength={200}
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://yourcafe.com (optional)"
                className="mt-1 w-full min-h-[40px] rounded-lg border border-[#DCD0C0] px-3 text-xs font-mono"
              />
            </div>

            {syncStatusMsg && (
              <p className="text-xs text-[#2B1810] bg-[#FAF5EE] border border-[#E4D9CB] rounded-lg px-3 py-2 break-words">
                {syncStatusMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={saving || testingSync}
              className="w-full min-h-[42px] rounded-lg bg-[#2B1810] text-white text-sm font-semibold hover:bg-[#3D2418] disabled:opacity-60"
            >
              {testingSync ? 'Checking domain...' : 'Save & Check Domain'}
            </button>
          </form>
        </SettingsModal>
      )}

      {/* MODAL: QR Code Settings */}
      {modal === 'qr' && (
        <SettingsModal title="QR Code" onClose={() => setModal('none')}>
          <div className="space-y-4">
            <p className="text-xs text-[#6E584B] break-words">
              Guests scan this code to open <strong>{displayHost}</strong>.
            </p>
            <div>
              <label htmlFor="qr-tbl" className="block text-xs font-medium text-[#6E584B]">
                Table Tag (optional)
              </label>
              <input
                id="qr-tbl"
                value={qrTableTag}
                onChange={(e) => setQrTableTag(e.target.value)}
                placeholder="e.g. Table 04"
                className="mt-1 w-full min-h-[40px] rounded-lg border border-[#DCD0C0] px-3 text-sm"
              />
            </div>
            <div className="flex flex-col items-center py-4 bg-[#FAF5EE] rounded-xl border border-[#E4D9CB]">
              <canvas ref={qrCanvasRef} className="rounded-lg bg-white p-1.5" />
              <p className="mt-2.5 text-[11px] font-mono text-[#6E584B] max-w-full break-all text-center px-3">
                {qrTargetUrl}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleCopy(qrTargetUrl, 'QR URL')}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] rounded-lg border border-[#DCD0C0] text-xs font-semibold hover:bg-[#FAF5EE]"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy URL</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadQr}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] rounded-lg bg-[#2B1810] text-white text-xs font-semibold hover:bg-[#3D2418]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PNG</span>
              </button>
            </div>
          </div>
        </SettingsModal>
      )}

      {/* MODAL: Printer Settings */}
      {modal === 'printer' && (
        <SettingsModal title="Printer & Bill Settings" onClose={() => setModal('none')}>
          <form onSubmit={(e) => void handleSavePrinter(e)} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <label htmlFor="pr-name" className="block text-xs font-medium text-[#6E584B]">Printer Label</label>
                <input id="pr-name" value={printerName} onChange={(e) => setPrinterName(e.target.value)} className="mt-1 w-full min-h-[40px] rounded-lg border border-[#DCD0C0] px-3 text-sm" />
              </div>
              <div className="min-w-0">
                <label htmlFor="pr-w" className="block text-xs font-medium text-[#6E584B]">Paper Width</label>
                <select id="pr-w" value={printerWidth} onChange={(e) => setPrinterWidth(e.target.value as '58mm' | '80mm')} className="mt-1 w-full min-h-[40px] rounded-lg border border-[#DCD0C0] bg-white px-2.5 text-sm">
                  <option value="58mm">58mm</option>
                  <option value="80mm">80mm</option>
                </select>
              </div>
            </div>
            <label className="flex items-center justify-between gap-2 rounded-lg bg-[#FAF5EE] border border-[#E4D9CB] p-3 text-xs font-medium text-[#241610]">
              <span>Printer marked ready</span>
              <input type="checkbox" checked={printerConnected} onChange={(e) => setPrinterConnected(e.target.checked)} className="w-4 h-4 accent-[#2B1810]" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <label htmlFor="pr-gst" className="block text-xs font-medium text-[#6E584B]">GSTIN</label>
                <input id="pr-gst" maxLength={24} value={gstNumber} onChange={(e) => setGstNumber(e.target.value)} placeholder="Optional" className="mt-1 w-full min-h-[40px] rounded-lg border border-[#DCD0C0] px-2.5 font-mono text-xs" />
              </div>
              <div className="min-w-0">
                <label htmlFor="pr-upi" className="block text-xs font-medium text-[#6E584B]">Cafe UPI ID</label>
                <input id="pr-upi" maxLength={80} value={cafeUpiId} onChange={(e) => setCafeUpiId(e.target.value)} placeholder="cafe@upi" className="mt-1 w-full min-h-[40px] rounded-lg border border-[#DCD0C0] px-2.5 font-mono text-xs" />
              </div>
            </div>
            <div>
              <label htmlFor="pr-foot" className="block text-xs font-medium text-[#6E584B]">Receipt Footer</label>
              <input id="pr-foot" maxLength={120} value={billFooterNote} onChange={(e) => setBillFooterNote(e.target.value)} className="mt-1 w-full min-h-[40px] rounded-lg border border-[#DCD0C0] px-3 text-sm" />
            </div>
            <button type="submit" disabled={saving} className="w-full min-h-[42px] rounded-lg bg-[#2B1810] text-white text-sm font-semibold hover:bg-[#3D2418]">
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </form>
        </SettingsModal>
      )}

      {/* MODAL: Staff Settings */}
      {modal === 'staff' && (
        <SettingsModal title="Staff & PINs" onClose={() => setModal('none')}>
          <div className="space-y-4">
            <form onSubmit={(e) => void handleAddStaff(e)} className="grid grid-cols-12 gap-2">
              <input required maxLength={60} value={staffName} onChange={(e) => setStaffName(e.target.value)} placeholder="Name" className="col-span-5 min-h-[38px] rounded-lg border border-[#DCD0C0] px-2.5 text-xs" />
              <select value={staffRole} onChange={(e) => setStaffRole(e.target.value as StaffMember['role'])} className="col-span-4 min-h-[38px] rounded-lg border border-[#DCD0C0] bg-white px-2 text-xs">
                <option value="cashier">Cashier</option>
                <option value="manager">Manager</option>
                <option value="kitchen">Kitchen</option>
                <option value="server">Server</option>
              </select>
              <input required maxLength={8} value={staffPin} onChange={(e) => setStaffPin(e.target.value)} placeholder="PIN" className="col-span-3 min-h-[38px] rounded-lg border border-[#DCD0C0] px-2 font-mono text-xs" />
              <button type="submit" className="col-span-12 inline-flex items-center justify-center gap-1.5 min-h-[38px] rounded-lg bg-[#2B1810] text-white text-xs font-semibold">
                <Plus className="w-3.5 h-3.5" />
                <span>Add Staff</span>
              </button>
            </form>
            <div className="divide-y divide-[#F1E9DF] max-h-60 overflow-y-auto">
              {staff.length === 0 ? (
                <p className="text-xs text-[#6E584B] text-center py-6">No staff members added.</p>
              ) : (
                staff.map((m) => (
                  <div key={m.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#241610] truncate">{m.name}</p>
                      <p className="text-xs text-[#6E584B] capitalize">
                        {m.role} · PIN: <span className="font-mono">{'•'.repeat(m.pin.length)}</span>
                      </p>
                    </div>
                    <button type="button" aria-label={`Remove ${m.name}`} onClick={() => void handleDeleteStaff(m)} className="p-2 text-[#9A8476] hover:text-red-700 shrink-0">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </SettingsModal>
      )}

      {/* MODAL: Android APK Download & Setup Guide */}
      {modal === 'apk' && (
        <SettingsModal title="Android App (APK) & Setup Guide" onClose={() => setModal('none')}>
          <div className="space-y-5">
            {/* Download block */}
            {apkLoading ? (
              <p className="text-xs text-[#6E584B]">Loading latest release info...</p>
            ) : isValidHttpsApkUrl(apkRelease?.apkUrl) ? (
              <div className="space-y-3 pb-4 border-b border-[#EFE6DA]">
                <div className="space-y-1">
                  <p className="text-xs font-mono text-[#6E584B] tabular-nums break-words">
                    {[
                      apkRelease?.version || APP_VERSION,
                      apkRelease?.fileSize || null,
                      apkRelease?.updatedAt ? `Updated ${formatDateShort(apkRelease.updatedAt)}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  {apkRelease?.releaseNotes && (
                    <p className="text-xs text-[#4A382E] leading-relaxed break-words">
                      {apkRelease.releaseNotes}
                    </p>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <a
                    href={apkRelease!.apkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-lg bg-[#2B1810] text-white text-xs font-semibold hover:bg-[#3D2418] transition-colors whitespace-nowrap"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>Download APK</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleCopy(apkRelease!.apkUrl, 'APK link')}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-lg border border-[#DCD0C0] bg-white text-[#241610] text-xs font-semibold hover:bg-[#FAF5EE] transition-colors whitespace-nowrap"
                  >
                    <Copy className="w-4 h-4 shrink-0" />
                    <span>Copy Link</span>
                  </button>
                </div>
                <p className="text-[11px] text-[#6E584B]">
                  Send the copied link to your counter tablet via WhatsApp or email to download there directly.
                </p>
              </div>
            ) : (
              <div className="rounded-lg border border-[#E4D9CB] bg-[#FAF5EE] p-3.5 space-y-2.5">
                <p className="text-xs text-[#241610] leading-relaxed">
                  APK link not published yet. Ask your {APP_NAME} provider for the APK file, or copy the web app link below to open and install from Chrome on your tablet.
                </p>
                <div className="flex items-center gap-1.5">
                  <input
                    readOnly
                    aria-label="Web app link"
                    value={window.location.origin}
                    className="flex-1 min-w-0 font-mono text-[11px] bg-white border border-[#DCD0C0] rounded-md px-2.5 py-2 text-[#241610]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopy(window.location.origin, 'App link')}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-md bg-white border border-[#DCD0C0] text-xs font-semibold text-[#241610] hover:bg-[#F3ECE2] shrink-0 whitespace-nowrap"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy</span>
                  </button>
                </div>
              </div>
            )}

            {/* Step-by-step sideload instructions */}
            <div className="space-y-2.5">
              <h4 className="font-display text-sm font-bold text-[#241610]">
                1. Install on Android tablet or POS terminal
              </h4>
              <ol className="space-y-2 text-xs text-[#5A473C] leading-relaxed list-decimal list-inside">
                <li>
                  Tap <strong className="text-[#241610]">Download APK</strong> above on your Android tablet, phone, or POS terminal (such as Sunmi or standard Android stand tablets).
                </li>
                <li>
                  When the download finishes, tap the notification or open the <strong className="text-[#241610]">Files / Downloads</strong> app and select the <span className="font-mono text-[#241610]">.apk</span> file.
                </li>
                <li>
                  If prompted, tap <strong className="text-[#241610]">Settings</strong> and turn on <strong className="text-[#241610]">Allow from this source</strong> (Install unknown apps) for Chrome or Files, then go back.
                </li>
                <li>
                  Tap <strong className="text-[#241610]">Install</strong>, wait a few seconds, and tap <strong className="text-[#241610]">Open</strong>.
                </li>
                <li>
                  Sign in with your cafe Google account and allow sound/notification access so incoming website orders chime at the counter.
                </li>
              </ol>
            </div>

            {/* Thermal printer & screen-sleep tips */}
            <div className="space-y-2.5 pt-4 border-t border-[#EFE6DA]">
              <h4 className="font-display text-sm font-bold text-[#241610]">
                2. Thermal printer &amp; screen-sleep tips
              </h4>
              <ul className="space-y-2 text-xs text-[#5A473C] leading-relaxed list-disc list-inside">
                <li>
                  <strong className="text-[#241610]">Pair printer first:</strong> Connect your 58mm or 80mm Bluetooth or USB thermal printer in Android <em>Settings → Connected devices</em> (or enable the built-in printer on POS terminals).
                </li>
                <li>
                  <strong className="text-[#241610]">Match paper width:</strong> Open <em>Settings → Printer &amp; Bill</em> in {APP_NAME} and select <strong className="text-[#241610]">58mm</strong> or <strong className="text-[#241610]">80mm</strong> to match your paper roll before printing KOTs or bills.
                </li>
                <li>
                  <strong className="text-[#241610]">Keep the counter screen awake:</strong> In Android <em>Display → Screen timeout</em>, set sleep to <strong>30 minutes</strong> or <strong>Never</strong> (or turn on <em>Stay awake while charging</em>) so staff never miss an order during rush hour.
                </li>
                <li>
                  <strong className="text-[#241610]">Prevent background sleep:</strong> Set {APP_NAME} battery usage to <strong className="text-[#241610]">Unrestricted</strong> so live order alerts and sound chimes continue reliably while plugged in.
                </li>
                <li>
                  <strong className="text-[#241610]">Counter stand tip:</strong> Turn off <em>Auto-rotate</em> if your tablet is mounted horizontally, and pin the app or add it to your dock for quick reopening after restarts.
                </li>
              </ul>
            </div>
          </div>
        </SettingsModal>
      )}

      {/* MODAL: Help */}
      {modal === 'help' && (
        <SettingsModal title="Help" onClose={() => setModal('none')}>
          <div className="space-y-3 text-sm text-[#5A473C] leading-relaxed">
            <p><strong className="text-[#241610]">Connecting your website:</strong> Open <em>Website Connection</em> to copy your live order link or embed code into your cafe website. Orders placed there drop directly into your Orders queue.</p>
            <p><strong className="text-[#241610]">Dish photos:</strong> Go to <em>Menu</em> to upload JPG, PNG, or WebP photos directly from your phone or laptop.</p>
            <p><strong className="text-[#241610]">Thermal printing:</strong> Connect a 58mm or 80mm USB/Bluetooth printer and tap Print KOT or Print Bill on any order.</p>
          </div>
        </SettingsModal>
      )}

      {/* MODAL: About */}
      {modal === 'about' && (
        <SettingsModal title={`About ${APP_NAME}`} onClose={() => setModal('none')}>
          <div className="space-y-2 text-sm text-[#5A473C]">
            <p className="font-semibold text-[#241610]">{APP_NAME} {APP_VERSION}</p>
            <p>Counter POS, KOT/bill printing, and online order queue for cafes.</p>
            <p className="text-xs pt-2 border-t border-[#F1E9DF] break-all">
              Cafe ID: <span className="font-mono text-[#241610]">{cafe.id}</span>
            </p>
          </div>
        </SettingsModal>
      )}
    </div>
  );
};

const SettingsModal: React.FC<{
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ title, onClose, children }) => (
  <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center sm:p-4">
    <div className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-xl border border-[#E4D9CB] shadow-xl max-h-[90vh] flex flex-col overflow-hidden">
      <div className="px-5 py-3.5 border-b border-[#EFE6DA] flex items-center justify-between gap-3">
        <h3 className="font-display text-base font-bold text-[#241610] truncate">{title}</h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="p-1.5 rounded-lg text-[#6E584B] hover:bg-[#FAF5EE] shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="p-5 overflow-y-auto pb-safe">{children}</div>
    </div>
  </div>
);
