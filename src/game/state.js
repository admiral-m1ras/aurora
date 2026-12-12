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

export class LevelState {
  constructor(level) {
    this.level = level;
    this.layout = [];
    this.selected = null;
    this.draft = { axis: 2, strength: 1, kind: 'B' };
  }
  get used() { return this.layout.length; }
  get strengthUsed() { return this.layout.reduce((s, m) => s + m.strength, 0); }
  find(slot) { return this.layout.find((m) => m.slot === slot); }
  canPlace(strength = this.draft.strength) {
    const b = this.level.budget;
    return this.used < b.modules && this.strengthUsed + strength <= b.strength;
  }
  place(slot) {
    if (!SLOT_BY_ID[slot] || this.find(slot)) return false;
    let st = this.draft.strength;
    const left = this.level.budget.strength - this.strengthUsed;
    if (st > left) st = left;
    if (st < 1 || this.used >= this.level.budget.modules) return false;
    this.layout.push({ slot, axis: this.draft.axis, strength: st, kind: this.draft.kind });
    this.selected = slot;
    return true;
  }
  remove(slot) {
    const n = this.layout.length;
    this.layout = this.layout.filter((m) => m.slot !== slot);
    if (this.selected === slot) this.selected = null;
    return this.layout.length !== n;
  }
  /** Поворот направления: следующая/предыдущая из 6 осей. */
  rotate(step) {
    const m = this.selected ? this.find(this.selected) : null;
    const target = m ?? this.draft;
    target.axis = (target.axis + step + 6) % 6;
    if (m) this.draft.axis = m.axis;
    return !!m;
  }
  setStrength(n) {
    const m = this.selected ? this.find(this.selected) : null;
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
  clear() { this.layout = []; this.selected = null; }
}
