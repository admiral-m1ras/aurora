// Шрифт заголовков Unbounded (SIL OFL 1.1, © The Unbounded Project Authors). Файлы встроены в сборку —
// без сетевых запросов. Кириллица и латиница, переменная насыщенность 200–900.
import cyr from '../assets/fonts/unbounded-cyrillic.woff2?inline';
import lat from '../assets/fonts/unbounded-latin.woff2?inline';

const FACES = [
  [cyr, 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116'],
  [lat, 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'],
];

/** Регистрирует шрифт; ошибки не мешают игре — останутся системные шрифты. */
export function loadFonts() {
  if (!('fonts' in document) || typeof FontFace === 'undefined') return Promise.resolve();
  return Promise.all(FACES.map(([url, unicodeRange]) => {
    const f = new FontFace('Unbounded', `url(${url}) format('woff2')`, { weight: '200 900', style: 'normal', unicodeRange, display: 'swap' });
    document.fonts.add(f);
    return f.load().catch(() => {});
  }));
}
