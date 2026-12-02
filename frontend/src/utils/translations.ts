import frJson from "../locales/fr.json";

export const SUPPORTED_LOCALES = ["en", "fr", "ar", "es", "it", "mt"] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: SupportedLocale = "fr";

export const LOCALE_LABELS: Record<SupportedLocale, string> = {
  en: "EN",
  fr: "FR",
  ar: "AR",
  es: "ES",
  it: "IT",
  mt: "MT",
};

export const LOCALE_FULL_NAMES: Record<SupportedLocale, string> = {
  en: "English",
  fr: "Français",
  ar: "العربية",
  es: "Español",
  it: "Italiano",
  mt: "Malti",
};

export const RTL_LOCALES: SupportedLocale[] = ["ar"];

type Dict = Record<string, string>;

const AR_FALLBACK_PHRASES: Dict = {
  home: "الرئيسية",
  dashboard: "لوحة القيادة",
  users: "المستخدمون",
  admin: "مسؤول",
  "super admin": "المسؤول المتميز",
  save: "حفظ",
  cancel: "إلغاء",
  delete: "حذف",
  edit: "تعديل",
  update: "تحديث",
  refresh: "تحديث",
  close: "إغلاق",
  open: "فتح",
  view: "عرض",
  loading: "جاري التحميل...",
  "loading...": "جاري التحميل...",
  search: "بحث",
  "search...": "بحث...",
  filter: "تصفية",
  status: "الحالة",
  actions: "الإجراءات",
  date: "التاريخ",
  created: "تاريخ الإنشاء",
  updated: "تاريخ التحديث",
  download: "تنزيل",
  upload: "رفع",
  public: "عام",
  private: "خاص",
  details: "التفاصيل",
  name: "الاسم",
  "full name": "الاسم الكامل",
  email: "البريد الإلكتروني",
  phone: "رقم الهاتف",
  address: "العنوان",
  yes: "نعم",
  no: "لا",
  all: "الكل",
  total: "الإجمالي",
  active: "نشط",
  inactive: "غير نشط",
  pending: "قيد المراجعة",
  approved: "تمت الموافقة",
  rejected: "مرفوض",
  trees: "أشجار العائلات",
  books: "الكتب والمخطوطات",
  audios: "التسجيلات الصوتية",
  documents: "الوثائق التاريخية",
  gallery: "المعرض التراثي",
  notes: "الملاحظات",
  tasks: "المهام",
  reminders: "التذكيرات",
  requests: "الطلبات",
  settings: "الإعدادات",
  help: "المساعدة",
  contact: "اتصل بنا",
  logout: "تسجيل الخروج",
  login: "تسجيل الدخول",
  signup: "إنشاء حساب",
  "sign in": "تسجيل الدخول",
  "sign up": "إنشاء حساب",
  "sign out": "تسجيل الخروج",
  "my account": "حسابي الشخصي",
  "export csv": "تصدير CSV",
  "request download": "طلب تنزيل",
  upgrade: "ترقية",
  "upgrade plan": "ترقية الباقة",
  overview: "نظرة عامة",
  pricing: "الأسعار والباقات",
  terms: "شروط الخدمة",
  privacy: "سياسة الخصوصية",
  refund: "سياسة الاسترداد",
  support: "الدعم والمساعدة",
  "technical support": "الدعم والمساعدة",
  "close sidebar": "إغلاق الشريط الجانبي",
  "welcome back": "مرحباً بعودتك",
  security: "الأمان",
  password: "كلمة المرور",
  "confirm password": "تأكيد كلمة المرور",
  notifications: "الإشعارات",
  localization: "التعريب واللغات",
  language: "اللغة",
  theme: "السمة والنمط",
  dark: "داكن",
  light: "فاتح",
  system: "النظام",
  individuals: "الأفراد",
  members: "الأعضاء",
  sources: "المصادر",
  archives: "الأرشيفات",
  governorate: "المحافظة",
  city: "المدينة",
  region: "المنطقة",
  birth: "الولادة",
  death: "الوفاة",
  marriage: "الزواج",
  father: "الأب",
  mother: "الأم",
  children: "الأبناء",
  spouse: "الزوج / الزوجة",
  notes_title: "الملاحظات والمسودات",
  genealogy: "علم الأنساب",
  heritage: "التراث التونسي",
  unlimited: "غير محدود",
  free: "مجاني",
  pro: "احترافي",
  enterprise: "مؤسسي",
  submit: "إرسال",
  confirm: "تأكيد",
  back: "رجوع",
  next: "متابعة",
  previous: "السابق",
  continue: "متابعة",
  select: "تحديد",
  choose: "اختر",
  remove: "إزالة",
  clear: "مسح",
  apply: "تطبيق",
  reset: "إعادة ضبط",
  preview: "معاينة",
  error: "خطأ",
  success: "نجاح",
  warning: "تحذير",
  info: "معلومات",
  category: "الفئة",
  code: "الرمز",
  reference: "المرجع",
  period: "الفترة",
  century: "القرن",
  author: "المؤلف",
  title: "العنوان",
  description: "الوصف",
  message: "الرسالة",
  subject: "الموضوع",
  recipient: "المستلم",
  send: "إرسال",
  read: "قراءة",
  unread: "غير مقروء",
  manage: "إدارة",
  view_all: "عرض الكل",
  see_more: "المزيد",
  learn_more: "معرفة المزيد",
  get_started: "ابدأ الآن",
};

const localeJsonLoaders: Record<SupportedLocale, () => Promise<Dict>> = {
  fr: async () => frJson as unknown as Dict,
  en: () => import("../locales/en.json").then((m) => m.default as unknown as Dict),
  ar: () => import("../locales/ar.json").then((m) => m.default as unknown as Dict),
  es: () => import("../locales/es.json").then((m) => m.default as unknown as Dict),
  it: () => import("../locales/it.json").then((m) => m.default as unknown as Dict),
  mt: () => import("../locales/mt.json").then((m) => m.default as unknown as Dict),
};

// All 6 locale JSON files are pre-merged and deduplicated at build/source time,
// so French is 100% ready synchronously and non-default locales load a single lean JSON chunk.
const dictionaries: Partial<Record<SupportedLocale, Dict>> = {
  fr: frJson as unknown as Dict,
};

const loadedLocales = new Set<SupportedLocale>(["fr"]);
const loadingLocales = new Map<SupportedLocale, Promise<void>>();

function lookupKey(dict: Dict | undefined, key: string): string | undefined {
  if (!dict) return undefined;
  let cur = key;
  while (true) {
    const val = dict[cur];
    if (val) return val;
    if (!cur.startsWith("legacy.")) return undefined;
    cur = cur.slice(7);
  }
}

/** Load locale dictionaries on demand (keeps initial JS bundle lean). */
export async function ensureLocaleLoaded(locale: string): Promise<void> {
  const normalized = ((locale || DEFAULT_LOCALE).toLowerCase() in localeJsonLoaders
    ? (locale || DEFAULT_LOCALE).toLowerCase()
    : DEFAULT_LOCALE) as SupportedLocale;

  if (loadedLocales.has(normalized) && dictionaries[normalized]) {
    return;
  }

  const existing = loadingLocales.get(normalized);
  if (existing) {
    await existing;
    return;
  }

  const task = (async () => {
    const json = await localeJsonLoaders[normalized]();
    dictionaries[normalized] = json;
    loadedLocales.add(normalized);
  })();

  loadingLocales.set(normalized, task);
  try {
    await task;
  } finally {
    loadingLocales.delete(normalized);
  }
}

/** No-op: default locale (fr) is already pre-merged and synchronously available. */
export function prefetchDefaultLocale(): void {
  // Default locale is complete on initial load.
}

export function isRtlLocale(locale: string): boolean {
  return RTL_LOCALES.includes(locale as SupportedLocale);
}

export function localeLabel(locale: string): string {
  const norm = (locale || "en").toLowerCase();
  return LOCALE_LABELS[norm as SupportedLocale] || norm.toUpperCase();
}

export function tForLocale(locale: string, key: string, fallback?: string): string {
  const normalizedLocale = (locale || DEFAULT_LOCALE).toLowerCase() as SupportedLocale;
  const isAr = normalizedLocale === "ar";
  const dict = dictionaries[normalizedLocale] || dictionaries.fr;

  const direct = lookupKey(dict, key);
  if (direct) {
    if (!isAr || /[\u0600-\u06FF]/.test(direct)) {
      return direct;
    }
  }

  if (isAr) {
    const arVal = lookupKey(dictionaries.ar, key);
    if (arVal && /[\u0600-\u06FF]/.test(arVal)) {
      return arVal;
    }
    if (fallback !== undefined && /[\u0600-\u06FF]/.test(fallback)) {
      return fallback;
    }
    if (fallback !== undefined) {
      const lowerFb = fallback.trim().toLowerCase();
      if (AR_FALLBACK_PHRASES[lowerFb]) {
        return AR_FALLBACK_PHRASES[lowerFb];
      }
    }
    const lowerKey = key.replace(/^((?:legacy\.)+)/, "").replace(/[._]/g, " ").trim().toLowerCase();
    if (AR_FALLBACK_PHRASES[lowerKey]) {
      return AR_FALLBACK_PHRASES[lowerKey];
    }
    const parts = lowerKey.split(/\s+/);
    if (parts.length > 1) {
      const translatedParts = parts.map((p) => AR_FALLBACK_PHRASES[p] || p);
      if (translatedParts.some((p) => /[\u0600-\u06FF]/.test(p))) {
        return translatedParts.join(" ");
      }
    }
    if (fallback !== undefined && /[\u0600-\u06FF]/.test(fallback)) {
      return fallback;
    }
    return AR_FALLBACK_PHRASES[parts[0]] || "جذور تونس";
  }

  const frVal = lookupKey(dictionaries.fr, key);
  if (frVal) {
    return frVal;
  }

  const enVal = lookupKey(dictionaries.en, key);
  if (enVal) {
    return enVal;
  }

  if (fallback !== undefined) {
    return fallback;
  }

  return key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function getTranslationsForLocale(locale: string): Record<string, string> {
  const norm = (locale || DEFAULT_LOCALE).toLowerCase() as SupportedLocale;
  return dictionaries[norm] || dictionaries.fr || {};
}
