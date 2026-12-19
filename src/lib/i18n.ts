export const languages = ['ar', 'en'] as const;
export type Lang = (typeof languages)[number];

export const dir = (lang: Lang) => (lang === 'ar' ? 'rtl' : 'ltr');
export const otherLang = (lang: Lang): Lang => (lang === 'ar' ? 'en' : 'ar');

const ui = {
  ar: { switchTo: 'English', skip: 'تخطَّ إلى المحتوى', menu: 'القائمة', menu: 'القائمة', view: 'شوف' },
  en: { switchTo: 'العربية', skip: 'Skip to content', menu: 'Main menu', menu: 'Main menu', view: 'View' },
} as const;

export const t = (lang: Lang) => ui[lang];
export const pick = <T extends Record<string, unknown>>(item: T, key: string, lang: Lang) =>
  (item[`${key}_${lang}`] as string) ?? '';
