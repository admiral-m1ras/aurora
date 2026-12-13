// Настраиваемые константы баланса. В node их можно переопределить переменной
// окружения AURORA_TUNING (JSON) — это нужно только инструментам подбора уровней.
const override = (() => {
  try { return JSON.parse(globalThis.process?.env?.AURORA_TUNING || '{}'); } catch { return {}; }
})();

export const TUNING = {
  bUnit: 0.8, // поле одного деления силы магнитного модуля
  eUnit: 4, // поле одного деления силы электрического модуля
  moduleRadius: 1.2,
  shells: [2.6, 4.2], // радиусы оболочек слотов: ближняя (s…) и дальняя (o…)
  earthB0: 8,
  ...override,
};
