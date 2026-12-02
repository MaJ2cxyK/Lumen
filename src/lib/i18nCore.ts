export type Lang = 'zh' | 'en';

const LANG_KEY = 'lumen.lang';

export function readLang(): Lang {
  try {
    return localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'zh';
  } catch {
    return 'zh';
  }
}

let current: Lang = readLang();

function applyDocumentLang(lang: Lang): void {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
  }
}

applyDocumentLang(current);

/** 供非 React 模块（常量表、工具函数）读取当前语言。 */
export function currentLang(): Lang {
  return current;
}

/** 非组件场景的双语取值；组件内优先使用 useI18n().t。 */
export function tr(zh: string, en: string): string {
  return current === 'en' ? en : zh;
}

export function setCurrentLang(lang: Lang): void {
  current = lang;
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    /* ignore */
  }
  applyDocumentLang(lang);
}
