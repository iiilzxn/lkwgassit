// ===== 核心类型定义 =====

/** 18属性ID */
export type ElementId =
  | 'normal' | 'grass' | 'fire' | 'water' | 'light' | 'ground'
  | 'ice' | 'dragon' | 'electric' | 'poison' | 'bug' | 'fighting'
  | 'flying' | 'cute' | 'ghost' | 'dark' | 'steel' | 'mystic';

/** 属性定义 */
export interface Element {
  id: ElementId;
  name: string;   // 中文名
  index: number;  // 矩阵索引
}

/** 性格定义 */
export interface Nature {
  name: string;           // 性格名称
  boost: StatKey;         // 加成属性
  nerf: StatKey;          // 削弱属性
  boost_factor: number;   // 1.2
  nerf_factor: number;    // 0.9
}

/** 6项能力值key */
export type StatKey = 'hp' | 'attack' | 'defense' | 'magic_attack' | 'magic_defense' | 'speed';

/** 种族值 */
export interface BaseStats {
  hp: number;
  attack: number;
  defense: number;
  magic_attack: number;
  magic_defense: number;
  speed: number;
  total: number;
}

/** 能力值（计算后） */
export interface ComputedStats {
  hp: number;
  attack: number;
  defense: number;
  magic_attack: number;
  magic_defense: number;
  speed: number;
}

/** 技能类型 */
export type SkillCategory = 'physical' | 'magical' | 'status' | 'defense';

/** 技能标签 - 6种 */
export type SkillTag =
  | 'counter_status'   // 应对状态
  | 'counter_attack'   // 应对攻击（物理）
  | 'counter_defense'  // 应对防御（魔法）
  | 'status'           // 状态
  | 'attack'           // 攻击
  | 'defense';         // 防御

/** 技能定义 */
export interface Skill {
  id: string;
  name: string;
  type: ElementId;         // 技能属性
  category: SkillCategory; // 物理/魔法/变化
  base_power: number;      // 基础威力（变化技为0）
  cost: number;            // 能量消耗
  priority: number;        // 先手值（可为负）
  tags: SkillTag[];        // 技能标签
  description: string;     // 描述
}

/** 宠物形态 */
export type FormStage = 'base' | 'stage1' | 'stage2' | 'final';
export type FormType = 'normal' | 'shiny' | 'boss';

/** 宠物定义 */
export interface Pet {
  id: string;
  number: string;         // NO.001
  name: string;           // 中文名
  name_en: string;        // 英文名
  elements: [ElementId] | [ElementId, ElementId]; // 1-2个属性
  willpower_element: ElementId | null; // 愿力属性（不享受本系加成）
  base_stats: BaseStats;  // 种族值
  form_stage: FormStage;
  form_type: FormType;
  skills: string[];       // 可学习技能ID列表
  bloodline_skills: string[]; // 血脉技能ID列表
  trait: string;          // 特性
  description: string;
  image_url: string;
}

/** 天分配置 - 每项最多3个属性有天分 */
export type TalentConfig = Partial<Record<StatKey, number>>;

/** 第五技能类型 */
export type FifthSkillType = 'willpower' | 'boss';

/** 宠物配置（用户编辑后的） */
export interface PetConfig {
  pet_id: string;
  nature: string;              // 性格名
  talent: TalentConfig;        // 天分 {hp?:0-10, attack?:0-10, ...} 最多3项
  level: number;               // 等级（默认60）
  bloodline: string | null;    // 激活的血脉
  skills: [string, string, string, string]; // 4个技能槽
  fifth_skill: FifthSkillType | null; // 第五技能（愿力/首领化）
  willpower_element: ElementId | null; // 愿力属性（覆盖宠物默认值）
}

/** 队伍 */
export interface Team {
  id: string;
  name: string;
  pets: (PetConfig | null)[]; // 6个槽位
  is_battle_ready: boolean;
}

// ===== 对战运行时类型 =====

/** 战场上的宠物状态 */
export interface BattlePetState {
  config: PetConfig;
  pet: Pet;
  current_hp: number;
  max_hp: number;
  current_energy: number;
  stats: ComputedStats;
  stat_modifiers: Record<string, number>; // 能力等级变化
  status_effects: StatusEffect[];
  is_active: boolean;
}

/** 状态效果 */
export interface StatusEffect {
  type: SkillTag;
  value: number;
  remaining_turns: number;
}

/** 对战行动 */
export type BattleAction =
  | { kind: 'skill'; slot: 1 | 2 | 3 | 4 }
  | { kind: 'willpower' }    // 愿力（第5技能）
  | { kind: 'switch'; to_index: number }
  | { kind: 'charge' };      // 聚能

/** 对战回合记录 */
export interface TurnRecord {
  turn: number;
  player1_action: BattleAction | null;
  player2_action: BattleAction | null;
  execution_order: [1 | 2, 1 | 2]; // 谁先出手
  events: BattleEvent[];
}

export type BattleEvent =
  | { kind: 'damage'; target: 1 | 2; amount: number; source: string }
  | { kind: 'heal'; target: 1 | 2; amount: number; source: string }
  | { kind: 'switch'; player: 1 | 2; from: string; to: string }
  | { kind: 'faint'; player: 1 | 2; pet_name: string }
  | { kind: 'buff'; target: 1 | 2; stat: string; amount: number }
  | { kind: 'debuff'; target: 1 | 2; stat: string; amount: number }
  | { kind: 'status'; target: 1 | 2; effect: string }
  | { kind: 'counter_success'; player: 1 | 2; skill: string }
  | { kind: 'message'; text: string };

/** 对战状态 */
export interface BattleState {
  player1_team: BattlePetState[];
  player2_team: BattlePetState[];
  player1_active: number;
  player2_active: number;
  player1_lives: number;
  player2_lives: number;
  turn: number;
  weather: string | null;
  weather_duration: number;
  turn_history: TurnRecord[];
  is_finished: boolean;
  winner: 1 | 2 | null;
}
