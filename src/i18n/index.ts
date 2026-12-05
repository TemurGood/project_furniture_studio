import type { Lang } from '../types';
import ru from './ru.json';
import uz from './uz.json';

const dictionaries: Record<Lang, Record<string, string>> = { ru, uz };

const LANG_KEY = 'gfs.lang';

export function loadLang(): Lang {
  const raw = localStorage.getItem(LANG_KEY);
  return raw === 'uz' ? 'uz' : 'ru';
}

export function saveLang(lang: Lang): void {
  localStorage.setItem(LANG_KEY, lang);
}

export function t(lang: Lang, key: string, vars?: Record<string, string | number>): string {
  const dict = dictionaries[lang] ?? dictionaries.ru;
  let text = dict[key] ?? dictionaries.ru[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replaceAll(`{${k}}`, String(v));
    }
  }
  return text;
}
