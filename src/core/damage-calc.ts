/**
 * 伤害计算器
 *
 * 显示威力 = (基础威力 + 固定威力) × 技能威力乘区 × 本系加成 × 克制系数 × 能力等级
 * 实际伤害 = 攻击能力值 × 显示威力 × 0.9024 / 防御能力值
 *
 * 固定威力加成和技能威力乘区在伤害计算时由用户填入，不是技能自身属性
 * 应对成功: 基础威力 = 3 × 原有基础威力
 * 愿力: 基础威力80，取攻击/魔攻高者，应对状态技能×1.5
 */
import { ElementId, Skill, SkillCategory, SkillTag, ComputedStats, TalentConfig } from './types';
import { getTypeMultiplier } from './element-matrix';
import { calcAllStats, getNatureModifier } from './ability-calc';

// ===== 基础计算 =====

/** 本系加成：宠物属性与技能属性一致时1.25，否则1.0 */
export function getSTAB(pet_elements: ElementId | ElementId[], skill_element: ElementId): number {
  const elements = Array.isArray(pet_elements) ? pet_elements : [pet_elements];
  return elements.includes(skill_element) ? 1.25 : 1.0;
}

/** 克制系数（含双属性） */
export function getTypeModifier(
  skill_element: ElementId,
  defender_elements: ElementId | ElementId[]
): number {
  return getTypeMultiplier(skill_element, defender_elements as ElementId | [ElementId, ElementId]);
}

/**
 * 能力等级计算
 * (1 + 我方攻击提升 + 敌方防御降低) / (1 + 我方攻击降低 + 敌方防御提升)
 */
export function calcPowerLevel(
  self_atk_boost: number,
  self_atk_debuff: number,
  enemy_def_boost: number,
  enemy_def_debuff: number,
): number {
  return (1 + self_atk_boost + enemy_def_debuff) / (1 + self_atk_debuff + enemy_def_boost);
}

/**
 * 计算显示威力（游戏内向玩家展示的数值）
 * fixed_power_boost 和 power_multiplier 在伤害计算时由用户填入
 */
export function calcDisplayPower(
  skill: Skill,
  counter_multiplier: number,
  pet_elements: ElementId | ElementId[],
  defender_elements: ElementId | ElementId[],
  fixed_power_boost: number = 0,
  power_multiplier: number = 1.0,
  power_level: number = 1.0,
): number {
  const effective_base = skill.base_power * counter_multiplier;

  const stab = getSTAB(pet_elements, skill.type);
  const type_mod = getTypeModifier(skill.type, defender_elements);

  const displayPower = (effective_base + fixed_power_boost)
    * power_multiplier
    * stab
    * type_mod
    * power_level;

  return Math.floor(displayPower);
}

/**
 * 计算实际伤害
 */
export function calcActualDamage(
  attack_stat: number,
  defense_stat: number,
  display_power: number,
): number {
  const raw = (attack_stat * display_power * 0.9024) / defense_stat;
  return Math.max(1, Math.floor(raw));
}

// ===== 综合计算 =====

export interface DamageInput {
  skill: Skill;
  counter_multiplier: number;  // 基础威力倍数（1.0=正常, 3.0=应对成功）
  attacker_stats: ComputedStats;
  defender_stats: ComputedStats;
  attacker_elements: ElementId | ElementId[];
  defender_elements: ElementId | ElementId[];
  fixed_power_boost: number;    // 用户输入
  power_multiplier: number;     // 用户输入
  self_atk_boost: number;
  self_atk_debuff: number;
  enemy_def_boost: number;
  enemy_def_debuff: number;
}

export interface DamageResult {
  display_power: number;
  actual_damage: number;
  attack_stat_used: number;
  defense_stat_used: number;
  stab: number;
  type_mod: number;
  power_level: number;
  breakdown: string;
}

/**
 * 完整伤害计算
 */
export function calcDamage(input: DamageInput): DamageResult {
  const { skill, counter_multiplier, attacker_stats, defender_stats,
    attacker_elements, defender_elements, fixed_power_boost, power_multiplier,
    self_atk_boost, self_atk_debuff, enemy_def_boost, enemy_def_debuff
  } = input;

  let attack_stat: number;
  let defense_stat: number;

  if (skill.category === 'physical') {
    attack_stat = attacker_stats.attack;
    defense_stat = defender_stats.defense;
  } else if (skill.category === 'magical') {
    attack_stat = attacker_stats.magic_attack;
    defense_stat = defender_stats.magic_defense;
  } else {
    // status / defense — 不造成直接伤害
    const label = skill.category === 'defense' ? '防御' : '状态';
    return {
      display_power: 0, actual_damage: 0,
      attack_stat_used: 0, defense_stat_used: 0,
      stab: 0, type_mod: 0, power_level: 0,
      breakdown: `${label}技能，不造成直接伤害`,
    };
  }

  const stab = getSTAB(attacker_elements, skill.type);
  const type_mod = getTypeModifier(skill.type, defender_elements);
  const power_level = calcPowerLevel(
    self_atk_boost, self_atk_debuff, enemy_def_boost, enemy_def_debuff
  );

  const display_power = calcDisplayPower(
    skill, counter_multiplier, attacker_elements, defender_elements,
    fixed_power_boost, power_multiplier, power_level
  );

  const actual_damage = calcActualDamage(attack_stat, defense_stat, display_power);

  return {
    display_power,
    actual_damage,
    attack_stat_used: attack_stat,
    defense_stat_used: defense_stat,
    stab,
    type_mod,
    power_level,
    breakdown: [
      `攻击: ${attack_stat} (${skill.category === 'physical' ? '物攻' : '魔攻'}) vs 防御: ${defense_stat}`,
      `基础威力: ${skill.base_power} × ${counter_multiplier}(倍数) = ${Math.floor(skill.base_power * counter_multiplier)}`,
      `固定威力加成: +${fixed_power_boost} | 威力乘区: ×${power_multiplier}`,
      `本系加成: ×${stab} | 克制系数: ×${type_mod} | 能力等级: ×${power_level.toFixed(2)}`,
      `显示威力: ${display_power}`,
      `实际伤害: ${attack_stat} × ${display_power} × 0.9024 / ${defense_stat} = ${actual_damage}`,
    ].join('\n'),
  };
}

// ===== 愿力计算 =====

export function calcWillpowerDamage(
  attacker_stats: ComputedStats,
  defender_stats: ComputedStats,
  defender_elements: ElementId | ElementId[],
  attacker_elements: ElementId | ElementId[],
  is_counter_status: boolean,
): DamageResult {
  const use_magic = attacker_stats.magic_attack > attacker_stats.attack;
  const attack_stat = use_magic ? attacker_stats.magic_attack : attacker_stats.attack;
  const defense_stat = use_magic ? defender_stats.magic_defense : defender_stats.defense;

  const skill_element = Array.isArray(attacker_elements) ? attacker_elements[0] : attacker_elements;
  const type_mod = getTypeModifier(skill_element, defender_elements);
  const counter_mult = is_counter_status ? 1.5 : 1.0;

  const base_power = 80 * counter_mult;
  const display_power = Math.floor(base_power * type_mod);
  const actual_damage = calcActualDamage(attack_stat, defense_stat, display_power);

  return {
    display_power,
    actual_damage,
    attack_stat_used: attack_stat,
    defense_stat_used: defense_stat,
    stab: 1.0,
    type_mod,
    power_level: 1.0,
    breakdown: [
      `愿力 (${use_magic ? '魔攻' : '物攻'}): ${attack_stat} vs ${defense_stat}`,
      `基础威力: 80${is_counter_status ? ' ×1.5(应对状态)' : ''}`,
      `克制系数: ×${type_mod}`,
      `显示威力: ${display_power}`,
      `实际伤害: ${actual_damage}`,
    ].join('\n'),
  };
}

// ===== 辅助函数 =====

/** 计算出手速度 */
export function calcActionSpeed(
  base_speed: number,
  skill_priority: number,
  action_type: 'skill' | 'switch' | 'willpower' | 'charge',
): number {
  if (action_type === 'switch') return 9999;
  if (action_type === 'charge') return -1;
  return base_speed + skill_priority;
}

/**
 * 判断应对是否成功
 * counter_status → 应对状态技能
 * counter_attack → 应对物理技能
 * counter_defense → 应对魔法/防御技能
 */
export function checkCounter(
  attacker_skill: Skill,
  defender_skill: Skill,
): boolean {
  const counterMap: Record<string, SkillCategory[]> = {
    counter_status: ['status'],
    counter_attack: ['physical'],
    counter_defense: ['magical', 'defense'],
  };
  for (const tag of defender_skill.tags) {
    if (tag in counterMap && counterMap[tag].includes(attacker_skill.category)) {
      return true;
    }
  }
  return false;
}
