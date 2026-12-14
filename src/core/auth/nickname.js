// 닉네임 다듬기, 검사, 자동 제안. DOM, 서버와 무관한 순수 함수.
import { appConfig } from '../../config/appConfig.js';

// 앞뒤 공백을 자르고, 연속 공백은 한 칸으로
export function normalizeNickname(raw) {
  return String(raw ?? '').trim().replace(/\s+/g, ' ');
}

/** @returns {{ ok: true, value: string } | { ok: false, reason: 'short'|'long'|'chars' }} */
export function validateNickname(raw, cfg = appConfig.nickname) {
  const value = normalizeNickname(raw);
  const len = [...value].length;
  if (len < cfg.minLength) return { ok: false, reason: 'short' };
  if (len > cfg.maxLength) return { ok: false, reason: 'long' };
  if (!cfg.pattern.test(value)) return { ok: false, reason: 'chars' };
  return { ok: true, value };
}

export function suggestNickname(random = Math.random, cfg = appConfig.nickname) {
  const pick = (list) => list[Math.floor(random() * list.length)];
  const max = 10 ** cfg.suffixDigits;
  const min = 10 ** (cfg.suffixDigits - 1);
  const num = min + Math.floor(random() * (max - min));
  return `${pick(cfg.adjectives)} ${pick(cfg.animals)} ${num}`;
}
