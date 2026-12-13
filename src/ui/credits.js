// Экран «Авторы». Планеты, Солнце, небо — шейдеры, звук — синтез WebAudio. Модели и текстуры гигантов — Мирас (adm1ral).
// Если появится внешний ассет — строка о нём и его лицензии добавляется сюда.

export const CREDITS = [
  ['Игра', 'Aurora — Мирас (adm1ral). Сделана для NIS GameJam 2026, тема «Физика — главная механика».'],
  ['Графика и звук', 'Процедурные шейдеры (планеты, Солнце, небо, сияние) и синтез звука WebAudio. Сторонних звуков нет.'],
  ['3D-модели', 'Модуль поля, спутник связи, метеоспутник, зонд, детектор и станция «Aurora» — Мирас (adm1ral), сделаны в Blender по скриптам, написанным с помощью ChatGPT (OpenAI).'],
  ['Текстуры планет', 'Юпитер, Сатурн, Уран, Нептун — Мирас (adm1ral), сгенерированы с помощью ChatGPT (OpenAI).'],
  ['Код', 'Написан с помощью Claude Code (Anthropic) по замыслу и под проверкой автора.'],
  ['Текстура Земли', 'NASA Visible Earth, «Blue Marble: Next Generation» (NASA Earth Observatory) — общественное достояние. Облака и огни городов — процедурные.'],
  ['Физика', 'Сила Лоренца F = q·(E + v×B), интегратор Бориса. Масштабы условные — см. «Досье».'],
  ['Факты в «Досье»', 'NASA (Planetary Fact Sheets, JPL, Webb), ESA, NOAA (NCEI, SWPC), British Geological Survey, статьи в Science и Nature Astronomy. Источники перечислены в досье каждой планеты.'],
  ['Шрифт', 'Unbounded — The Unbounded Project Authors, лицензия SIL Open Font License 1.1 (пакет @fontsource-variable/unbounded 5.3.1). Шрифт встроен в игру, текст лицензии — в исходниках (src/assets/fonts/OFL-Unbounded.txt).'],
  ['Библиотека', 'three.js 0.187.0 — лицензия MIT, текст ниже. Сборка — Vite (MIT).'],
];

export const THREE_LICENSE = `The MIT License

Copyright © 2010-2026 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.`;
