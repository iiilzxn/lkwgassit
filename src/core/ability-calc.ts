/**
 * 能力值计算器
 * 根据种族值、天分（每项独立，最多3项）、等级、性格修正计算最终能力值
 */
import { BaseStats, ComputedStats, Nature, StatKey, TalentConfig } from './types';

const DEFAULT_LEVEL = 60;

/** 获取某项的天分值（没有天分=0） */
export function getTalent(talent: TalentConfig | undefined, stat: StatKey): number {
  if (!talent) return 0;
  return talent[stat] ?? 0;
}

/** 计算单一非HP能力值 */
export function calcNonHPStat(
  base_stat: number,
  level: number,
  talent_val: number,
  nature_mod: number
): number {
  const L = (base_stat + talent_val * 3) / 100;
  const raw = (L * level + L * 50 + 10) * nature_mod + 50;
  return Math.floor(raw);
}

/** 计算HP能力值 */
export function calcHPStat(
  base_hp: number,
  level: number,
  talent_val: number,
  nature_mod: number
): number {
  const L = (base_hp + talent_val * 3) / 100;
  const raw = ((2 * L + 1) * level + L * 50 + 10) * nature_mod + 100;
  return Math.floor(raw);
}

/** 获取性格对某项能力的修正系数 */
export function getNatureModifier(nature: Nature, stat: StatKey): number {
  if (nature.boost === stat) return nature.boost_factor;
  if (nature.nerf === stat) return nature.nerf_factor;
  return 1.0;
}

/** 计算完整能力值（天分按每项独立） */
export function calcAllStats(
  base: BaseStats,
  nature: Nature,
  talent: TalentConfig,
  level: number = DEFAULT_LEVEL
): ComputedStats {
  return {
    hp: calcHPStat(base.hp, level, getTalent(talent, 'hp'), getNatureModifier(nature, 'hp')),
    attack: calcNonHPStat(base.attack, level, getTalent(talent, 'attack'), getNatureModifier(nature, 'attack')),
    defense: calcNonHPStat(base.defense, level, getTalent(talent, 'defense'), getNatureModifier(nature, 'defense')),
    magic_attack: calcNonHPStat(base.magic_attack, level, getTalent(talent, 'magic_attack'), getNatureModifier(nature, 'magic_attack')),
    magic_defense: calcNonHPStat(base.magic_defense, level, getTalent(talent, 'magic_defense'), getNatureModifier(nature, 'magic_defense')),
    speed: calcNonHPStat(base.speed, level, getTalent(talent, 'speed'), getNatureModifier(nature, 'speed')),
  };
}

/** 计算种族值总和 */
export function calcTotalBaseStats(base: BaseStats): number {
  return base.hp + base.attack + base.defense + base.magic_attack + base.magic_defense + base.speed;
}
