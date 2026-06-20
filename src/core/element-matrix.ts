/**
 * 属性克制计算
 * 18x18矩阵，支持双属性
 */
import { ElementId } from './types';

// 自制矩阵数据（从elements.json加载，这里内联一份供运行时使用）
// row = 攻击方, col = 防御方
const MATRIX: number[][] = [
  [1,   1,   1,   1,   1,   0.5, 1,   1,   1,   1,   1,   1,   1,   1,   0.5, 1,   0.5, 1  ], // normal
  [1,   1,   0.5, 2,   2,   2,   1,   0.5, 1,   0.5, 0.5, 1,   0.5, 1,   1,   1,   0.5, 1  ], // grass
  [1,   2,   1,   0.5, 1,   0.5, 2,   0.5, 1,   1,   2,   1,   1,   1,   1,   1,   2,   1  ], // fire
  [1,   0.5, 2,   1,   1,   2,   0.5, 0.5, 1,   1,   1,   1,   1,   1,   1,   1,   2,   1  ], // water
  [1,   0.5, 1,   1,   1,   1,   0.5, 1,   1,   1,   1,   1,   1,   1,   2,   2,   1,   1  ], // light
  [1,   0.5, 2,   1,   1,   1,   2,   1,   2,   2,   1,   0.5, 1,   1,   1,   1,   1,   1  ], // ground
  [1,   2,   0.5, 1,   1,   2,   0.5, 2,   1,   1,   1,   1,   2,   1,   1,   1,   0.5, 1  ], // ice
  [1,   1,   1,   1,   1,   1,   1,   2,   1,   1,   1,   1,   1,   1,   1,   1,   0.5, 1  ], // dragon
  [1,   0.5, 1,   2,   1,   0.5, 1,   0.5, 0.5, 1,   1,   1,   2,   1,   1,   1,   1,   1  ], // electric
  [1,   2,   1,   1,   1,   0.5, 1,   1,   1,   0.5, 1,   1,   1,   2,   0.5, 1,   0.5, 1  ], // poison
  [1,   2,   0.5, 1,   1,   1,   1,   1,   1,   0.5, 1,   0.5, 0.5, 0.5, 0.5, 2,   0.5, 2  ], // bug
  [2,   1,   1,   1,   1,   2,   2,   1,   1,   0.5, 0.5, 1,   0.5, 0.5, 0.5, 2,   2,   0.5], // fighting
  [1,   2,   1,   1,   1,   0.5, 1,   0.5, 0.5, 1,   2,   2,   1,   1,   1,   1,   0.5, 1  ], // flying
  [1,   1,   0.5, 1,   1,   1,   1,   2,   1,   0.5, 1,   2,   1,   1,   1,   2,   0.5, 1  ], // cute
  [0.5, 1,   1,   1,   2,   1,   1,   1,   1,   1,   1,   1,   1,   1,   2,   0.5, 1,   2  ], // ghost
  [1,   1,   1,   1,   0.5, 1,   1,   1,   1,   2,   1,   0.5, 1,   2,   2,   0.5, 1,   1  ], // dark
  [1,   1,   0.5, 0.5, 1,   2,   2,   1,   0.5, 1,   1,   1,   1,   2,   1,   1,   0.5, 1  ], // steel
  [1,   1,   1,   1,   0.5, 1,   1,   1,   1,   2,   1,   2,   1,   1,   1,   1,   0.5, 0.5], // mystic
];

const ELEMENT_INDEX: Record<string, number> = {
  normal: 0, grass: 1, fire: 2, water: 3, light: 4, ground: 5,
  ice: 6, dragon: 7, electric: 8, poison: 9, bug: 10, fighting: 11,
  flying: 12, cute: 13, ghost: 14, dark: 15, steel: 16, mystic: 17,
};

/**
 * 获取攻击方对防御方的属性克制倍数
 * 双属性：两个倍数的乘积，最大3.0，最小0.25
 */
export function getTypeMultiplier(
  attacker_element: ElementId,
  defender_elements: ElementId | [ElementId, ElementId]
): number {
  const atkIdx = ELEMENT_INDEX[attacker_element];
  if (atkIdx === undefined) return 1.0;

  const defElements = Array.isArray(defender_elements) ? defender_elements : [defender_elements];

  let multiplier = 1.0;
  for (const defEl of defElements) {
    const defIdx = ELEMENT_INDEX[defEl];
    if (defIdx === undefined) continue;
    multiplier *= MATRIX[atkIdx][defIdx];
  }

  // 截断：最多3倍，最低0.25
  return Math.max(0.25, Math.min(3.0, multiplier));
}

/**
 * 获取两个防御属性对攻击属性的综合克制倍数
 * 用于计算双属性宠物受到攻击时的伤害倍率
 */
export function getDefenseMultiplier(
  attacker_element: ElementId,
  defender_elements: ElementId[]
): number {
  return getTypeMultiplier(attacker_element, defender_elements as [ElementId, ElementId]);
}

/**
 * 双属性下所有攻击属性的克制关系表
 * 返回每个攻击属性对该防御组合的倍率
 */
export function getFullTypeChart(defender_elements: ElementId[]): Record<ElementId, number> {
  const elements = Object.keys(ELEMENT_INDEX) as ElementId[];
  const chart: Record<string, number> = {};
  for (const el of elements) {
    chart[el] = getTypeMultiplier(el, defender_elements as [ElementId, ElementId]);
  }
  return chart;
}
