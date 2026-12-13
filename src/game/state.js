// Состояние уровня: раскладка модулей, бюджет, выбор; прогресс в localStorage.
import { SLOT_BY_ID } from './slots.js';

const KEY = 'aurora-progress-v1';

export function loadProgress() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : { stars: {} };
  } catch {
    return { stars: {} };
  }
}

export function saveProgress(p) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* игра работает и без хранилища */ }
}

/** Ключ модуля: в одном слоте могут стоять магнитный (B) и электрический (E) модули. */
export const keyOf = (slot, kind = 'B') => (kind === 'E' ? `${slot}|E` : slot);

export class LevelState {
  constructor(level) {
    this.level = level;
    this.layout = [];
    this.selected = null; // ключ модуля (keyOf)
    this.draft = { axis: 2, strength: 1, kind: 'B' };
  }
  get allowE() { return !!this.level.budget.allowE; }
  get used() { return this.layout.length; }
  get strengthUsed() { return this.layout.reduce((s, m) => s + m.strength, 0); }
  /** Модуль по ключу; ключ без «|E» — магнитный модуль слота. */
  find(key) { return key ? this.layout.find((m) => keyOf(m.slot, m.kind ?? 'B') === key) : undefined; }
  at(slot, kind) { return this.find(keyOf(slot, kind)); }
  /** Есть ли в слоте хоть один модуль. */
  occupied(slot) { return this.layout.some((m) => m.slot === slot); }
  canPlace(strength = this.draft.strength) {
    const b = this.level.budget;
    return this.used < b.modules && this.strengthUsed + strength <= b.strength;
  }
  place(slot) {
    const kind = this.allowE ? this.draft.kind : 'B';
    if (!SLOT_BY_ID[slot] || this.at(slot, kind)) return false;
    let st = this.draft.strength;
    const left = this.level.budget.strength - this.strengthUsed;
    if (st > left) st = left;
    if (st < 1 || this.used >= this.level.budget.modules) return false;
    this.layout.push({ slot, axis: this.draft.axis, strength: st, kind });
    this.selected = keyOf(slot, kind);
    return true;
  }
  /** Переносит модуль в другую точку. Нельзя туда, где уже стоит модуль того же вида. */
  move(key, slot) {
    const m = this.find(key);
    const kind = m?.kind ?? 'B';
    if (!m || !SLOT_BY_ID[slot] || m.slot === slot || this.at(slot, kind)) return false;
    m.slot = slot;
    if (this.selected === key) this.selected = keyOf(slot, kind);
    return true;
  }
  remove(key) {
    const n = this.layout.length;
    this.layout = this.layout.filter((m) => keyOf(m.slot, m.kind ?? 'B') !== key);
    if (this.selected === key) this.selected = null;
    return this.layout.length !== n;
  }
  /** Поворот направления: следующая/предыдущая из 6 осей. */
  rotate(step) {
    const m = this.find(this.selected);
    const target = m ?? this.draft;
    target.axis = (target.axis + step + 6) % 6;
    if (m) this.draft.axis = m.axis;
    return !!m;
  }
  setStrength(n) {
    const m = this.find(this.selected);
    if (m) {
      const other = this.strengthUsed - m.strength;
      const allowed = Math.min(n, this.level.budget.strength - other);
      if (allowed < 1) return false;
      m.strength = allowed;
      this.draft.strength = n;
      return true;
    }
    this.draft.strength = n;
    return false;
  }
  /** Переключает вид нового модуля: магнитный ↔ электрический. */
  toggleKind() {
    if (!this.allowE) return false;
    this.draft.kind = this.draft.kind === 'E' ? 'B' : 'E';
    this.selected = null;
    return true;
  }
  clear() { this.layout = []; this.selected = null; }
}
