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

function filterArabic(dict: Dict = {}): Dict {
  const result: Dict = {};
  for (const [k, v] of Object.entries(dict)) {
    if (typeof v === "string" && /[\u0600-\u06FF]/.test(v)) {
      result[k] = v;
    }
  }
  return result;
}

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

type LocaleHelpers = {
  SOURCE_FALLBACK_TRANSLATIONS: Partial<Record<SupportedLocale, Dict>>;
  AUTO_TRANSLATIONS: Partial<Record<SupportedLocale, Dict>>;
  FEATURE_TRANSLATIONS: Partial<Record<SupportedLocale, Dict>>;
  ADDITION_TRANSLATIONS: Partial<Record<SupportedLocale, Dict>>;
  englishGeneratedTranslations: Dict;
};

let helpers: LocaleHelpers | null = null;
let helpersPromise: Promise<LocaleHelpers> | null = null;

const localeJsonLoaders: Record<SupportedLocale, () => Promise<Dict>> = {
  fr: async () => frJson as unknown as Dict,
  en: () => import("../locales/en.json").then((m) => m.default as unknown as Dict),
  ar: () => import("../locales/ar.json").then((m) => m.default as unknown as Dict),
  es: () => import("../locales/es.json").then((m) => m.default as unknown as Dict),
  it: () => import("../locales/it.json").then((m) => m.default as unknown as Dict),
  mt: () => import("../locales/mt.json").then((m) => m.default as unknown as Dict),
};

const dictionaries: Partial<Record<SupportedLocale, Dict>> = {
  // Ship default locale immediately; enrich with helpers asynchronously.
  fr: { ...(frJson as unknown as Dict) },
};

const loadedLocales = new Set<SupportedLocale>(["fr"]);
const loadingLocales = new Map<SupportedLocale, Promise<void>>();
let helpersMergedIntoFr = false;

async function loadHelpers(): Promise<LocaleHelpers> {
  if (helpers) return helpers;
  if (!helpersPromise) {
    helpersPromise = Promise.all([
      import("./sourceFallbackTranslations"),
      import("./generatedTranslations"),
      import("./featureTranslations"),
      import("./siteAdditionTranslations"),
      import("./englishGeneratedTranslations"),
    ]).then(
      ([
        sourceFallback,
        generated,
        feature,
        addition,
        englishGenerated,
      ]) => {
        helpers = {
          SOURCE_FALLBACK_TRANSLATIONS: sourceFallback.SOURCE_FALLBACK_TRANSLATIONS,
          AUTO_TRANSLATIONS: generated.AUTO_TRANSLATIONS,
          FEATURE_TRANSLATIONS: feature.FEATURE_TRANSLATIONS,
          ADDITION_TRANSLATIONS: addition.ADDITION_TRANSLATIONS,
          englishGeneratedTranslations: englishGenerated.englishGeneratedTranslations,
        };
        return helpers;
      }
    );
  }
  return helpersPromise;
}

function mergeLocale(locale: SupportedLocale, json: Dict, h: LocaleHelpers): Dict {
  if (locale === "ar") {
    return {
      ...filterArabic(h.SOURCE_FALLBACK_TRANSLATIONS.ar),
      ...filterArabic(h.AUTO_TRANSLATIONS.ar),
      ...filterArabic(h.FEATURE_TRANSLATIONS.ar),
      ...json,
      ...filterArabic(h.ADDITION_TRANSLATIONS.ar),
    };
  }
  if (locale === "en") {
    return {
      ...h.englishGeneratedTranslations,
      ...(h.SOURCE_FALLBACK_TRANSLATIONS.en || {}),
      ...(h.AUTO_TRANSLATIONS.en || {}),
      ...(h.FEATURE_TRANSLATIONS.en || {}),
      ...json,
      ...(h.ADDITION_TRANSLATIONS.en || {}),
    };
  }
  return {
    ...(h.SOURCE_FALLBACK_TRANSLATIONS[locale] || {}),
    ...(h.AUTO_TRANSLATIONS[locale] || {}),
    ...(h.FEATURE_TRANSLATIONS[locale] || {}),
    ...json,
    ...(h.ADDITION_TRANSLATIONS[locale] || {}),
  };
}

/** Load locale dictionaries on demand (keeps initial JS bundle lean). */
export async function ensureLocaleLoaded(locale: string): Promise<void> {
  const normalized = ((locale || DEFAULT_LOCALE).toLowerCase() in localeJsonLoaders
    ? (locale || DEFAULT_LOCALE).toLowerCase()
    : DEFAULT_LOCALE) as SupportedLocale;

  const h = await loadHelpers();

  if (!helpersMergedIntoFr) {
    dictionaries.fr = mergeLocale("fr", frJson as unknown as Dict, h);
    helpersMergedIntoFr = true;
    loadedLocales.add("fr");
  }

  if (normalized === "fr" || (loadedLocales.has(normalized) && dictionaries[normalized])) {
    return;
  }

  const existing = loadingLocales.get(normalized);
  if (existing) {
    await existing;
    return;
  }

  const task = (async () => {
    const json = await localeJsonLoaders[normalized]();
    dictionaries[normalized] = mergeLocale(normalized, json, h);
    loadedLocales.add(normalized);
  })();

  loadingLocales.set(normalized, task);
  try {
    await task;
  } finally {
    loadingLocales.delete(normalized);
  }
}

/** Warm helpers + default locale in the background after first paint. */
export function prefetchDefaultLocale(): void {
  void ensureLocaleLoaded(DEFAULT_LOCALE);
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

  if (dict && dict[key]) {
    if (!isAr || /[\u0600-\u06FF]/.test(dict[key])) {
      return dict[key];
    }
  }

  const rawFb = helpers?.SOURCE_FALLBACK_TRANSLATIONS?.[normalizedLocale];
  if (rawFb && rawFb[key]) {
    if (!isAr || /[\u0600-\u06FF]/.test(rawFb[key])) {
      return rawFb[key];
    }
  }

  if (isAr) {
    const arDict = dictionaries.ar;
    if (arDict?.[key] && /[\u0600-\u06FF]/.test(arDict[key])) {
      return arDict[key];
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
    const lowerKey = key.replace(/[._]/g, " ").trim().toLowerCase();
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

  if (dictionaries.fr && dictionaries.fr[key]) {
    return dictionaries.fr[key];
  }

  if (dictionaries.en && dictionaries.en[key]) {
    return dictionaries.en[key];
  }

  if (helpers?.SOURCE_FALLBACK_TRANSLATIONS?.en?.[key]) {
    return helpers.SOURCE_FALLBACK_TRANSLATIONS.en[key];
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
