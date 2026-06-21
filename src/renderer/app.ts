/**
 * 宠物对战模拟器 - 渲染进程
 * 宠物图鉴管理 / 技能图鉴管理 / 能力计算器 / 伤害计算器
 * 数据持久化: localStorage
 */

// ===== Electron API 类型声明 =====

interface Window {
  electronAPI?: {
    listPetImages: () => Promise<string[]>;
    invoke: (channel: string, ...args: unknown[]) => Promise<unknown>;
    saveFileDialog: (defaultName: string, content: string) => Promise<{ success: boolean; error?: string }>;
    openFileDialog: () => Promise<{ success: boolean; error?: string; content?: string }>;
    setMenuBarVisibility: (visible: boolean) => Promise<boolean | null>;
    getMenuBarVisibility: () => Promise<boolean>;
  };
}

// ===== 类型 =====

type ElementId = 'normal' | 'grass' | 'fire' | 'water' | 'light' | 'ground'
  | 'ice' | 'dragon' | 'electric' | 'poison' | 'bug' | 'fighting'
  | 'flying' | 'cute' | 'ghost' | 'dark' | 'steel' | 'mystic';

type SkillCategory = 'physical' | 'magical' | 'status' | 'defense';
type StatKey = 'hp' | 'attack' | 'defense' | 'magic_attack' | 'magic_defense' | 'speed';

/** 技能标签 - 6种 */
type SkillTag = 'counter_status' | 'counter_attack' | 'counter_defense' | 'status' | 'attack' | 'defense';

interface Skill {
  id: string; name: string; type: ElementId; category: SkillCategory;
  base_power: number; cost: number; priority: number;
  tags: SkillTag[]; description: string;
}

interface BaseStats { hp: number; attack: number; defense: number; magic_attack: number; magic_defense: number; speed: number; total?: number; }
interface ComputedStats { hp: number; attack: number; defense: number; magic_attack: number; magic_defense: number; speed: number; }
type TalentConfig = Partial<Record<StatKey, number>>;
type FifthSkillType = 'willpower' | 'boss';

interface PetConfig {
  pet_id: string;
  nature: string;
  talent: TalentConfig;
  level: number;
  bloodline: string | null;
  skills: [string, string, string, string];
  fifth_skill: FifthSkillType | null;
  willpower_element: ElementId | null;
}

interface Team {
  id: string;
  name: string;
  pets: (PetConfig | null)[];
  is_battle_ready: boolean;
}

interface Pet {
  id: string; number: string; name: string; name_en: string;
  elements: [ElementId] | [ElementId, ElementId];
  willpower_element: ElementId | null; // 愿力属性（不享受本系加成）
  base_stats: BaseStats;
  form_stage: string; form_type: string; skills: string[];
  bloodline_skills: string[]; trait: string; description: string; image_url: string;
}

interface Nature { name: string; boost: StatKey; nerf: StatKey; boost_factor: number; nerf_factor: number; }

// ===== 常量 =====

const ELEMENTS: { id: ElementId; name: string; index: number }[] = [
  { id: 'normal', name: '普通', index: 0 }, { id: 'grass', name: '草', index: 1 },
  { id: 'fire', name: '火', index: 2 }, { id: 'water', name: '水', index: 3 },
  { id: 'light', name: '光', index: 4 }, { id: 'ground', name: '地', index: 5 },
  { id: 'ice', name: '冰', index: 6 }, { id: 'dragon', name: '龙', index: 7 },
  { id: 'electric', name: '电', index: 8 }, { id: 'poison', name: '毒', index: 9 },
  { id: 'bug', name: '虫', index: 10 }, { id: 'fighting', name: '武', index: 11 },
  { id: 'flying', name: '翼', index: 12 }, { id: 'cute', name: '萌', index: 13 },
  { id: 'ghost', name: '幽', index: 14 }, { id: 'dark', name: '恶', index: 15 },
  { id: 'steel', name: '机械', index: 16 }, { id: 'mystic', name: '幻', index: 17 },
];

const MATRIX: number[][] = [
  [1,   1,   1,   1,   1,   0.5, 1,   1,   1,   1,   1,   1,   1,   1,   0.5, 1,   0.5, 1  ],
  [1,   1,   0.5, 2,   2,   2,   1,   0.5, 1,   0.5, 0.5, 1,   0.5, 1,   1,   1,   0.5, 1  ],
  [1,   2,   1,   0.5, 1,   0.5, 2,   0.5, 1,   1,   2,   1,   1,   1,   1,   1,   2,   1  ],
  [1,   0.5, 2,   1,   1,   2,   0.5, 0.5, 1,   1,   1,   1,   1,   1,   1,   1,   2,   1  ],
  [1,   0.5, 1,   1,   1,   1,   0.5, 1,   1,   1,   1,   1,   1,   1,   2,   2,   1,   1  ],
  [1,   0.5, 2,   1,   1,   1,   2,   1,   2,   2,   1,   0.5, 1,   1,   1,   1,   1,   1  ],
  [1,   2,   0.5, 1,   1,   2,   0.5, 2,   1,   1,   1,   1,   2,   1,   1,   1,   0.5, 1  ],
  [1,   1,   1,   1,   1,   1,   1,   2,   1,   1,   1,   1,   1,   1,   1,   1,   0.5, 1  ],
  [1,   0.5, 1,   2,   1,   0.5, 1,   0.5, 0.5, 1,   1,   1,   2,   1,   1,   1,   1,   1  ],
  [1,   2,   1,   1,   1,   0.5, 1,   1,   1,   0.5, 1,   1,   1,   2,   0.5, 1,   0.5, 1  ],
  [1,   2,   0.5, 1,   1,   1,   1,   1,   1,   0.5, 1,   0.5, 0.5, 0.5, 0.5, 2,   0.5, 2  ],
  [2,   1,   1,   1,   1,   2,   2,   1,   1,   0.5, 0.5, 1,   0.5, 0.5, 0.5, 2,   2,   0.5],
  [1,   2,   1,   1,   1,   0.5, 1,   0.5, 0.5, 1,   2,   2,   1,   1,   1,   1,   0.5, 1  ],
  [1,   1,   0.5, 1,   1,   1,   1,   2,   1,   0.5, 1,   2,   1,   1,   1,   2,   0.5, 1  ],
  [0.5, 1,   1,   1,   2,   1,   1,   1,   1,   1,   1,   1,   1,   1,   2,   0.5, 1,   2  ],
  [1,   1,   1,   1,   0.5, 1,   1,   1,   1,   2,   1,   0.5, 1,   2,   2,   0.5, 1,   1  ],
  [1,   1,   0.5, 0.5, 1,   2,   2,   1,   0.5, 1,   1,   1,   1,   2,   1,   1,   0.5, 1  ],
  [1,   1,   1,   1,   0.5, 1,   1,   1,   1,   2,   1,   2,   1,   1,   1,   1,   0.5, 0.5],
];

const NATURES: Record<string, Nature> = {
  '固执': { name: '固执', boost: 'attack', nerf: 'magic_attack', boost_factor: 1.2, nerf_factor: 0.9 },
  '开朗': { name: '开朗', boost: 'speed', nerf: 'magic_attack', boost_factor: 1.2, nerf_factor: 0.9 },
  '保守': { name: '保守', boost: 'magic_attack', nerf: 'attack', boost_factor: 1.2, nerf_factor: 0.9 },
  '胆小': { name: '胆小', boost: 'speed', nerf: 'attack', boost_factor: 1.2, nerf_factor: 0.9 },
  '踏实': { name: '踏实', boost: 'hp', nerf: 'speed', boost_factor: 1.2, nerf_factor: 0.9 },
  '勇敢': { name: '勇敢', boost: 'attack', nerf: 'speed', boost_factor: 1.2, nerf_factor: 0.9 },
  '沉默': { name: '沉默', boost: 'hp', nerf: 'attack', boost_factor: 1.2, nerf_factor: 0.9 },
  '平和': { name: '平和', boost: 'hp', nerf: 'magic_attack', boost_factor: 1.2, nerf_factor: 0.9 },
  '冷静': { name: '冷静', boost: 'magic_attack', nerf: 'speed', boost_factor: 1.2, nerf_factor: 0.9 },
};

const SKILL_TAG_LABELS: Record<SkillTag, string> = {
  counter_status: '应对状态', counter_attack: '应对攻击', counter_defense: '应对防御',
  status: '状态', attack: '攻击', defense: '防御',
};

const STAT_LABELS: Record<StatKey, string> = {
  hp: 'HP', attack: '攻击', defense: '防御',
  magic_attack: '魔攻', magic_defense: '魔防', speed: '速度',
};

const ELEMENT_INDEX: Record<string, number> = {};
ELEMENTS.forEach((el, i) => { ELEMENT_INDEX[el.id] = i; });

// ===== 主题管理 =====

type ThemeMode = 'dark' | 'light' | 'system';
let _theme: ThemeMode = 'dark';
let _menuBarVisible: boolean = true;

const THEME_LABELS: Record<ThemeMode, string> = {
  dark: '🌙 深色',
  light: '☀️ 浅色',
  system: '💻 系统',
};

function loadTheme(): void {
  const saved = localStorage.getItem('theme') as ThemeMode | null;
  _theme = saved && ['dark', 'light', 'system'].includes(saved) ? saved : 'dark';
  applyTheme();
  // 监听系统主题变化
  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', () => { if (_theme === 'system') applyTheme(); });
  }
}

function applyTheme(): void {
  let resolved: 'dark' | 'light';
  if (_theme === 'system') {
    resolved = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } else {
    resolved = _theme;
  }
  document.documentElement.setAttribute('data-theme', resolved);

  // 更新设置面板中的主题标签
  const label = document.getElementById('settings-theme-label');
  if (label) label.textContent = THEME_LABELS[_theme];
}

function cycleTheme(): void {
  const modes: ThemeMode[] = ['dark', 'light', 'system'];
  const idx = modes.indexOf(_theme);
  _theme = modes[(idx + 1) % modes.length];
  localStorage.setItem('theme', _theme);
  applyTheme();
}

/** 切换设置菜单显示 */
function toggleSettingsMenu(): void {
  const dropdown = document.getElementById('settings-dropdown');
  if (!dropdown) return;
  dropdown.style.display = dropdown.style.display === 'none' ? 'block' : 'none';
}

/** 点击外部关闭设置菜单 */
document.addEventListener('click', (e: MouseEvent) => {
  const settings = document.getElementById('header-settings');
  const dropdown = document.getElementById('settings-dropdown');
  if (settings && dropdown && !settings.contains(e.target as Node)) {
    dropdown.style.display = 'none';
  }
});

/** 切换菜单栏可见性 */
async function toggleMenuBar(): Promise<void> {
  _menuBarVisible = !_menuBarVisible;
  const api = window.electronAPI;
  if (api) {
    await api.setMenuBarVisibility(_menuBarVisible);
  }
  localStorage.setItem('menu_bar_visible', String(_menuBarVisible));
  updateMenuBarLabel();
}

/** 加载菜单栏设置 */
async function loadMenuBarSetting(): Promise<void> {
  const saved = localStorage.getItem('menu_bar_visible');
  _menuBarVisible = saved !== null ? saved === 'true' : true;
  const api = window.electronAPI;
  if (api) {
    await api.setMenuBarVisibility(_menuBarVisible);
  }
  updateMenuBarLabel();
}

function updateMenuBarLabel(): void {
  const label = document.getElementById('settings-menubar-label');
  if (label) label.textContent = _menuBarVisible ? '显示中' : '已隐藏';
}

/** 暴露给全局作用域 */
(window as any).cycleTheme = cycleTheme;
(window as any).toggleSettingsMenu = toggleSettingsMenu;
(window as any).toggleMenuBar = toggleMenuBar;

// ===== 工具函数 =====

function uid(prefix: string): string {
  return prefix + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
}

/** 获取下一个可用宠物编号（提取现有编号中最大数字+1） */
function getNextPetNumber(): string {
  let maxNum = 0;
  for (const pet of pets) {
    const match = pet.number.match(/\d+/);
    if (match) {
      const num = parseInt(match[0], 10);
      if (num > maxNum) maxNum = num;
    }
  }
  return String(maxNum + 1).padStart(3, '0');
}

/** 在宠物表单中显示行内错误（替代 alert，避免 Electron 焦点丢失） */
function showPetFormError(msg: string): void {
  const el = document.getElementById('pet-form-error');
  if (el) { el.textContent = msg; el.style.display = 'block'; }
}

function loadData<T>(key: string, fallback: T): T {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
  catch { return fallback; }
}
function saveData<T>(key: string, data: T): void { localStorage.setItem(key, JSON.stringify(data)); }

// ===== 全局状态 =====

function safeLoadArray<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const data = JSON.parse(raw);
    if (!Array.isArray(data)) {
      console.warn(`localStorage[${key}] is not an array, resetting`);
      localStorage.removeItem(key);
      return fallback;
    }
    return data;
  } catch {
    console.warn(`localStorage[${key}] parse error, resetting`);
    localStorage.removeItem(key);
    return fallback;
  }
}

function safeLoadRecord(key: string, fallback: Record<string, unknown>): Record<string, unknown> {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const data = JSON.parse(raw);
    if (typeof data !== 'object' || data === null || Array.isArray(data)) {
      console.warn(`localStorage[${key}] is not an object, resetting`);
      localStorage.removeItem(key);
      return fallback;
    }
    return data;
  } catch {
    console.warn(`localStorage[${key}] parse error, resetting`);
    localStorage.removeItem(key);
    return fallback;
  }
}

let pets: Pet[] = safeLoadArray<Pet>('pets', []);
let skills: Skill[] = safeLoadArray<Skill>('skills', []);
let customNatures: Record<string, Nature> = safeLoadRecord('custom_natures', {}) as Record<string, Nature>;

// 迁移旧格式技能（无tags → 转tags空数组）
skills = skills.map(s => {
  if (!s.tags) (s as any).tags = [];
  return s;
});

// 迁移旧格式宠物（无willpower_element → 设为null）
pets = pets.map(p => {
  if (!('willpower_element' in p)) (p as any).willpower_element = null;
  return p;
});

// 迁移旧格式性格（无name字段）
try {
  for (const key of Object.keys(customNatures)) {
    if (customNatures[key] && typeof customNatures[key] === 'object' && !customNatures[key].name) {
      customNatures[key].name = key;
    }
  }
  saveData('custom_natures', customNatures);
} catch (e) {
  console.warn('customNatures migration failed, resetting:', e);
  customNatures = {};
  saveData('custom_natures', customNatures);
}

/** 获取所有性格（预设 + 自定义），过滤无效数据 */
function getAllNatures(): Record<string, Nature> {
  const result: Record<string, Nature> = { ...NATURES };
  for (const [key, n] of Object.entries(customNatures)) {
    // 跳过与预设重名的、或缺少必要字段的
    if (key in NATURES) continue;
    if (!n || !n.boost || !n.nerf) continue;
    if (!(n.boost in STAT_LABELS) || !(n.nerf in STAT_LABELS)) continue;
    result[key] = n;
  }
  return result;
}

// ===== 队伍数据层 =====

const MAX_TEAMS = 15;
let teams: Team[] = safeLoadArray<Team>('teams', []);

function initTeams(): void {
  while (teams.length < MAX_TEAMS) {
    teams.push({ id: uid('team'), name: `队伍 ${teams.length + 1}`, pets: Array(6).fill(null), is_battle_ready: false });
  }
  if (teams.length > MAX_TEAMS) teams.length = MAX_TEAMS;
  for (const t of teams) {
    if (!t.pets || t.pets.length < 6) {
      const padded: (PetConfig | null)[] = Array(6).fill(null);
      for (let i = 0; i < Math.min(t.pets.length, 6); i++) padded[i] = t.pets[i];
      t.pets = padded;
    }
  }
}

function saveTeams(): void { saveData('teams', teams); }

// ===== 队伍编辑器状态 =====

let teCurrentIndex: number = 0;         // 当前编辑的队伍索引
let teWorkingTeam: Team | null = null;  // 当前编辑中的队伍副本
let teSelectedSlot: number | null = null;   // 选中的槽位 (0-5)
let teSelectedPetId: string | null = null;  // 从搜索选中的宠物ID
let teTempConfig: PetConfig | null = null;  // 临时编辑的配置

// 队伍编辑器内的宠物搜索状态
let teFilterName: string = '';
let teFilterElement: string = '';
let teSortKey: string = 'total';
let teSortDesc: boolean = true;

// 队伍编辑器技能筛选状态
let teSkillFilterName: string = '';
let teSkillFilterCategory: string = '';
let teSkillFilterElement: string = '';

/** 生成性格下拉选项 */
function natureOptions(selected?: string): string {
  const all = getAllNatures();
  return Object.keys(all).map(n => {
    const na = all[n];
    const preset = n in NATURES;
    const label = `${n} (${STAT_LABELS[na.boost]}↑ ${STAT_LABELS[na.nerf]}↓)${preset ? '' : ' [自]'}`;
    const sel = selected === n ? ' selected' : '';
    return `<option value="${n}"${sel}>${label}</option>`;
  }).join('');
}

/** 获取宠物图片的显示路径 */
function petImageSrc(imageUrl: string): string {
  if (!imageUrl) return '';
  // 旧格式 base64 data URL，直接返回
  if (imageUrl.startsWith('data:')) return imageUrl;
  // 新格式：文件名，通过 petimg:// 协议加载
  return `petimg://img/${encodeURIComponent(imageUrl)}`;
}

function getTalentVal(talent: TalentConfig | undefined, stat: StatKey): number {
  return talent?.[stat] ?? 0;
}

function getNatureModifier(nature: Nature, stat: StatKey): number {
  if (nature.boost === stat) return nature.boost_factor;
  if (nature.nerf === stat) return nature.nerf_factor;
  return 1.0;
}

function calcHPStat(base_hp: number, level: number, talent_val: number, nature_mod: number): number {
  const L = (base_hp + talent_val * 3) / 100;
  return Math.ceil(((2 * L + 1) * level + L * 50 + 10) * nature_mod + 100);
}

function calcNonHPStat(base_stat: number, level: number, talent_val: number, nature_mod: number): number {
  const L = (base_stat + talent_val * 3) / 100;
  return Math.ceil((L * level + L * 50 + 10) * nature_mod + 50);
}

function calcAllStats(base: BaseStats, nature: Nature, level: number, talent: TalentConfig): ComputedStats {
  return {
    hp: calcHPStat(base.hp, level, getTalentVal(talent, 'hp'), getNatureModifier(nature, 'hp')),
    attack: calcNonHPStat(base.attack, level, getTalentVal(talent, 'attack'), getNatureModifier(nature, 'attack')),
    defense: calcNonHPStat(base.defense, level, getTalentVal(talent, 'defense'), getNatureModifier(nature, 'defense')),
    magic_attack: calcNonHPStat(base.magic_attack, level, getTalentVal(talent, 'magic_attack'), getNatureModifier(nature, 'magic_attack')),
    magic_defense: calcNonHPStat(base.magic_defense, level, getTalentVal(talent, 'magic_defense'), getNatureModifier(nature, 'magic_defense')),
    speed: calcNonHPStat(base.speed, level, getTalentVal(talent, 'speed'), getNatureModifier(nature, 'speed')),
  };
}

// ===== 伤害计算 =====

function getTypeMultiplier(atkEl: ElementId, defEls: ElementId[]): number {
  const atkIdx = ELEMENT_INDEX[atkEl];
  if (atkIdx === undefined) return 1.0;
  let mult = 1.0;
  for (const defEl of defEls) {
    const defIdx = ELEMENT_INDEX[defEl];
    if (defIdx !== undefined) mult *= MATRIX[atkIdx][defIdx];
  }
  return Math.max(0.25, Math.min(3.0, mult));
}

function getSTAB(petEls: ElementId[], skillEl: ElementId): number {
  return petEls.includes(skillEl) ? 1.25 : 1.0;
}

function calcPowerLevel(self_atk_boost: number, self_atk_debuff: number, enemy_def_boost: number, enemy_def_debuff: number): number {
  return (1 + self_atk_boost + enemy_def_debuff) / (1 + self_atk_debuff + enemy_def_boost);
}

function calcDisplayPower(
  skill: Skill, counter_mult: number, petEls: ElementId[],
  defenderEls: ElementId[], fixed_power_boost: number, power_multiplier: number, powerLevel: number
): number {
  const effective_base = skill.base_power * counter_mult;
  const stab = getSTAB(petEls, skill.type);
  const typeMod = getTypeMultiplier(skill.type, defenderEls);
  return (effective_base + fixed_power_boost) * power_multiplier * stab * typeMod * powerLevel;
}

function calcActualDamage(atkStat: number, defStat: number, displayPower: number): number {
  return Math.max(1, Math.ceil((atkStat * displayPower * 0.9024) / defStat));
}

// ===== UI 基础 =====

// ===== 数据压缩 (JSON + base64 编码，可靠且足够小) =====
const DataPack = {
  /** 压缩 JSON 对象为字符串 */
  pack(obj: unknown): string {
    const json = JSON.stringify(obj);
    // 使用 btoa 进行 base64 编码（处理 Unicode）
    return btoa(unescape(encodeURIComponent(json)));
  },
  /** 解压字符串为 JSON 对象 */
  unpack(str: string): unknown {
    const json = decodeURIComponent(escape(atob(str)));
    return JSON.parse(json);
  }
};

function getEl<T extends HTMLElement>(id: string): T { return document.getElementById(id) as T; }

function init(): void {
  loadTheme();
  loadMenuBarSetting();
  initTeams();
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab((btn as HTMLElement).dataset.tab!));
  });
  switchTab('pokedex');
}

function switchTab(tabId: string): void {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', (b as HTMLElement).dataset.tab === tabId));
  document.querySelectorAll('.tab-content').forEach(c => (c as HTMLElement).style.display = c.id === 'tab-' + tabId ? 'block' : 'none');
  if (tabId === 'pokedex') { bindFilterEvents(); renderPetList(); }
  if (tabId === 'skills') { bindSkillFilterEvents(); renderSkillList(); }
  if (tabId === 'ability-calc') renderAbilityCalc();
  if (tabId === 'damage-calc') renderDamageCalc();
  if (tabId === 'teams') renderTeamList();
}

/** 绑定筛选栏事件（仅首次） */
let _filterEventsBound = false;
function bindFilterEvents(): void {
  if (_filterEventsBound) return;
  _filterEventsBound = true;

  const nameInput = getEl<HTMLInputElement>('filter-name');
  const elSelect = getEl<HTMLSelectElement>('filter-element');
  const sortSelect = getEl<HTMLSelectElement>('filter-sort');
  const orderBtn = getEl('filter-order');

  nameInput?.addEventListener('input', () => {
    filterName = nameInput.value;
    renderPetList();
  });
  elSelect?.addEventListener('change', () => {
    filterElement = elSelect.value;
    renderPetList();
  });
  sortSelect?.addEventListener('change', () => {
    sortKey = sortSelect.value;
    renderPetList();
  });
  orderBtn?.addEventListener('click', () => {
    sortDesc = !sortDesc;
    renderPetList();
  });
}

/** 绑定技能筛选栏事件（仅首次） */
let _skillFilterEventsBound = false;
function bindSkillFilterEvents(): void {
  if (_skillFilterEventsBound) return;
  _skillFilterEventsBound = true;

  const nameInput = getEl<HTMLInputElement>('sk-filter-name');
  const catSelect = getEl<HTMLSelectElement>('sk-filter-category');
  const elSelect = getEl<HTMLSelectElement>('sk-filter-element');

  nameInput?.addEventListener('input', () => {
    skillFilterName = nameInput.value;
    renderSkillList();
  });
  catSelect?.addEventListener('change', () => {
    skillFilterCategory = catSelect.value;
    renderSkillList();
  });
  elSelect?.addEventListener('change', () => {
    skillFilterElement = elSelect.value;
    renderSkillList();
  });
}

function closeModal(): void { getEl('modal-container').innerHTML = ''; }

/** 自定义确认对话框 — 替代原生 confirm()，避免 Electron 焦点窃取问题 */
function showConfirm(message: string, onConfirm: () => void): void {
  const html = `
  <div class="modal-overlay" id="confirm-modal">
    <div class="modal" style="max-width:420px;text-align:center;">
      <p style="margin:0 0 20px;font-size:1.05em;line-height:1.6;">${message}</p>
      <div class="modal-actions" style="justify-content:center;">
        <button class="btn btn-danger" id="confirm-btn-ok">确定</button>
        <button class="btn btn-secondary" id="confirm-btn-cancel">取消</button>
      </div>
    </div>
  </div>`;
  getEl('modal-container').innerHTML = html;
  getEl('confirm-btn-ok').addEventListener('click', () => { closeModal(); onConfirm(); });
  getEl('confirm-btn-cancel').addEventListener('click', () => closeModal());
}

/** 自定义提示对话框 — 替代原生 alert()，避免 Electron 焦点窃取问题 */
function showAlert(message: string, onClose?: () => void): void {
  const html = `
  <div class="modal-overlay" id="alert-modal">
    <div class="modal" style="max-width:420px;text-align:center;">
      <p style="margin:0 0 20px;font-size:1.05em;line-height:1.6;white-space:pre-wrap;">${message}</p>
      <div class="modal-actions" style="justify-content:center;">
        <button class="btn" id="alert-btn-ok">确定</button>
      </div>
    </div>
  </div>`;
  getEl('modal-container').innerHTML = html;
  getEl('alert-btn-ok').addEventListener('click', () => { closeModal(); if (onClose) onClose(); });
}

// ===== 宠物图鉴 =====

// 筛选/排序状态
let filterName: string = '';
let filterElement: string = '';   // ElementId or ''
let sortKey: string = 'total';    // 'total' | StatKey
let sortDesc: boolean = true;     // true=降序, false=升序

// 技能筛选状态
let skillFilterName: string = '';
let skillFilterCategory: string = '';  // SkillCategory or ''
let skillFilterElement: string = '';   // ElementId or ''

/** 计算种族值和 */
function totalBaseStats(p: Pet): number {
  return p.base_stats.hp + p.base_stats.attack + p.base_stats.defense
    + p.base_stats.magic_attack + p.base_stats.magic_defense + p.base_stats.speed;
}

/** 获取筛选+排序后的宠物列表 */
function getFilteredPets(): Pet[] {
  let result = [...pets];

  // 名称模糊筛选
  if (filterName.trim()) {
    const kw = filterName.trim().toLowerCase();
    result = result.filter(p => p.name.toLowerCase().includes(kw));
  }

  // 系别筛选（匹配第一或第二属性）
  if (filterElement) {
    result = result.filter(p => {
      if (Array.isArray(p.elements)) {
        return p.elements.includes(filterElement as ElementId);
      }
      return p.elements === filterElement;
    });
  }

  // 排序
  result.sort((a, b) => {
    let va: number, vb: number;
    if (sortKey === 'total') {
      va = totalBaseStats(a);
      vb = totalBaseStats(b);
    } else {
      va = a.base_stats[sortKey as keyof BaseStats] ?? 0;
      vb = b.base_stats[sortKey as keyof BaseStats] ?? 0;
    }
    return sortDesc ? vb - va : va - vb;
  });

  return result;
}

/** 获取筛选后的技能列表（类别 + 属性 + 名称模糊，AND 逻辑） */
function getFilteredSkills(): Skill[] {
  let result = [...skills];

  if (skillFilterName.trim()) {
    const kw = skillFilterName.trim().toLowerCase();
    result = result.filter(s => s.name.toLowerCase().includes(kw));
  }

  if (skillFilterCategory) {
    result = result.filter(s => s.category === skillFilterCategory);
  }

  if (skillFilterElement) {
    result = result.filter(s => s.type === skillFilterElement);
  }

  return result;
}

function renderPetList(): void {
  const container = getEl('pet-list');

  // 初始化系别下拉选项
  const elFilter = getEl<HTMLSelectElement>('filter-element');
  if (elFilter && elFilter.options.length <= 1) {
    ELEMENTS.forEach(e => {
      const opt = document.createElement('option');
      opt.value = e.id;
      opt.textContent = e.name;
      elFilter.appendChild(opt);
    });
    // 恢复之前选中的值
    if (filterElement) elFilter.value = filterElement;
  }

  // 同步 UI 控件状态
  const nameInput = getEl<HTMLInputElement>('filter-name');
  if (nameInput && nameInput.value !== filterName) nameInput.value = filterName;
  if (elFilter && elFilter.value !== filterElement) elFilter.value = filterElement;
  const sortSelect = getEl<HTMLSelectElement>('filter-sort');
  if (sortSelect && sortSelect.value !== sortKey) sortSelect.value = sortKey;
  const orderBtn = getEl('filter-order');
  if (orderBtn) orderBtn.textContent = sortDesc ? '↓ 降序' : '↑ 升序';

  const filtered = getFilteredPets();

  // 更新计数
  const countEl = getEl('filter-count');
  if (countEl) countEl.textContent = `共 ${filtered.length} / ${pets.length} 只`;

  if (pets.length === 0) {
    container.innerHTML = '<div class="empty">暂无宠物数据<br><br>点击"添加宠物"开始录入</div>';
    return;
  }

  if (filtered.length === 0) {
    container.innerHTML = '<div class="empty">没有匹配的宠物<br><br>请调整筛选条件</div>';
    return;
  }

  container.innerHTML = filtered.map(p => {
    const els = Array.isArray(p.elements) ? p.elements.map(e => ELEMENTS.find(el => el.id === e)?.name || e).join(' / ') : '';
    const willpowerName = p.willpower_element ? ELEMENTS.find(e => e.id === p.willpower_element)?.name : '';
    const total = totalBaseStats(p);
    const imgHtml = p.image_url
      ? `<img class="pet-thumb" src="${petImageSrc(p.image_url)}" alt="${p.name}" onerror="this.style.display='none'">`
      : '';
    return `
    <div class="card pet-card" onclick="editPet('${p.id}')">
      ${imgHtml}
      <div class="card-header">
        <span class="pet-number">${p.number || '???'}</span>
        <strong>${p.name}</strong>
        <span class="pet-name-en">${p.name_en}</span>
      </div>
      <div class="card-body">
        <div class="pet-types">${els}</div>
        ${willpowerName ? `<div class="pet-willpower">愿力: <span>${willpowerName}</span></div>` : ''}
        <div class="pet-stats-small">
          <span>HP:${p.base_stats.hp}</span><span>攻:${p.base_stats.attack}</span><span>防:${p.base_stats.defense}</span>
          <span>魔攻:${p.base_stats.magic_attack}</span><span>魔防:${p.base_stats.magic_defense}</span><span>速:${p.base_stats.speed}</span>
        </div>
        <div class="pet-total">种族值和: <strong>${total}</strong></div>
      </div>
      <button class="btn-sm btn-danger" onclick="event.stopPropagation();deletePet('${p.id}')">删除</button>
    </div>`;
  }).join('');
}

function showPetForm(petId?: string): void {
  const existing = petId ? pets.find(p => p.id === petId) : null;
  const elOptions = ELEMENTS.map(e => `<option value="${e.id}">${e.name}</option>`).join('');

  const imgPreview = existing?.image_url
    ? `<div class="pet-img-preview"><img src="${petImageSrc(existing.image_url)}" style="max-width:120px;max-height:120px;border-radius:8px;" onerror="this.style.display='none'"><br><small>已有图片: ${existing.image_url}</small></div>`
    : '';

  const nextNumber = existing ? '' : getNextPetNumber();

  const html = `
  <div class="modal-overlay" id="pet-modal">
    <div class="modal">
      <h2>${existing ? '编辑宠物' : '添加宠物'}</h2>
      <div id="pet-form-error" class="form-error" style="display:none;"></div>
      <div class="form-grid">
        <label>编号<input id="pet-number" value="${existing?.number || nextNumber}" placeholder="NO.001"></label>
        <label>中文名<input id="pet-name" value="${existing?.name || ''}"></label>
        <label>英文名<input id="pet-name-en" value="${existing?.name_en || ''}"></label>
        <label>属性1<select id="pet-el1">${elOptions}</select></label>
        <label>属性2<select id="pet-el2"><option value="">无</option>${elOptions}</select></label>
        <label>愿力属性<select id="pet-willpower"><option value="">无</option>${elOptions}</select></label>
        <label>特性<input id="pet-trait" value="${existing?.trait || ''}"></label>
        <label>形态<select id="pet-form"><option>原始形态</option><option>一阶</option><option>二阶</option><option>最终形态</option></select></label>
      </div>
      <div class="form-row" style="margin-bottom:12px;">
        <label>宠物图片
          <div style="display:flex;align-items:center;gap:8px;">
            <button type="button" class="btn-sm btn-secondary" onclick="showImagePicker()">选择图片</button>
            <span id="pet-img-name" style="font-size:0.8em;color:var(--text-muted)">${existing?.image_url ? `当前: ${existing.image_url}` : '未选择'}</span>
            ${existing?.image_url ? `<button type="button" class="btn-sm btn-danger" onclick="clearPetImage()">×</button>` : ''}
          </div>
        </label>
        ${imgPreview}
        <input type="hidden" id="pet-image-data" value="${existing?.image_url || ''}">
      </div>
      <h3>种族值</h3>
      <div class="form-grid form-grid-6">
        <label>HP<input type="number" id="pet-hp" value="${existing?.base_stats.hp || 0}" min="0" max="255"></label>
        <label>攻击<input type="number" id="pet-atk" value="${existing?.base_stats.attack || 0}" min="0" max="255"></label>
        <label>防御<input type="number" id="pet-def" value="${existing?.base_stats.defense || 0}" min="0" max="255"></label>
        <label>魔攻<input type="number" id="pet-matk" value="${existing?.base_stats.magic_attack || 0}" min="0" max="255"></label>
        <label>魔防<input type="number" id="pet-mdef" value="${existing?.base_stats.magic_defense || 0}" min="0" max="255"></label>
        <label>速度<input type="number" id="pet-spd" value="${existing?.base_stats.speed || 0}" min="0" max="255"></label>
      </div>
      <label>描述<textarea id="pet-desc" rows="2">${existing?.description || ''}</textarea></label>
      <div class="modal-actions">
        <button class="btn" onclick="savePet('${petId || ''}')">保存</button>
        <button class="btn btn-secondary" onclick="closeModal()">取消</button>
      </div>
    </div>
  </div>`;

  getEl('modal-container').innerHTML = html;
  if (existing) {
    getEl<HTMLSelectElement>('pet-el1').value = existing.elements[0];
    if (existing.elements.length > 1 && existing.elements[1]) getEl<HTMLSelectElement>('pet-el2').value = existing.elements[1];
    if (existing.willpower_element) getEl<HTMLSelectElement>('pet-willpower').value = existing.willpower_element;
    getEl<HTMLSelectElement>('pet-form').value = existing.form_stage;
  }
  // 输入时自动清除错误提示
  getEl<HTMLInputElement>('pet-name').addEventListener('input', () => {
    const err = document.getElementById('pet-form-error');
    if (err) { err.textContent = ''; err.style.display = 'none'; }
  });
  getEl<HTMLInputElement>('pet-number').addEventListener('input', () => {
    const err = document.getElementById('pet-form-error');
    if (err) { err.textContent = ''; err.style.display = 'none'; }
  });
}

// 宠物图片临时存储（在 modal 中选中但尚未保存的文件名）
let _pendingPetImage: string | null = null;

// 保存选择器打开前的宠物表单 HTML + 字段值（用于选完后恢复）
let _savedPetFormHtml: string = '';
let _savedPetFormValues: Record<string, string> = {};

/** 保存当前宠物表单的所有字段值（innerHTML 不保留 select/input 的运行时值） */
function capturePetFormValues(): Record<string, string> {
  const values: Record<string, string> = {};
  const fieldIds = ['pet-number', 'pet-name', 'pet-name-en', 'pet-el1', 'pet-el2',
    'pet-willpower', 'pet-trait', 'pet-form', 'pet-hp', 'pet-atk', 'pet-def', 'pet-matk', 'pet-mdef',
    'pet-spd', 'pet-desc', 'pet-image-data'];
  for (const id of fieldIds) {
    const el = document.getElementById(id) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null;
    if (el) values[id] = el.value;
  }
  return values;
}

/** 恢复之前保存的宠物表单字段值 */
function restorePetFormValues(values: Record<string, string>): void {
  for (const [id, value] of Object.entries(values)) {
    const el = document.getElementById(id) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null;
    if (el) el.value = value;
  }
}

/** 展示 pet_img 目录下所有图片，供用户选择 */
async function showImagePicker(): Promise<void> {
  const images = window.electronAPI ? await window.electronAPI.listPetImages() : [];

  if (images.length === 0) {
    showAlert('pet_img 目录下暂无图片文件\n\n请将图片放入 src/pet_img/ 文件夹后重新构建');
    return;
  }

  // 保存当前表单 HTML + 字段值以便选完后恢复
  _savedPetFormValues = capturePetFormValues();
  _savedPetFormHtml = getEl('modal-container').innerHTML;

  const gridHtml = images.map((f: string) => `
    <div class="img-picker-item" data-img-name="${f.toLowerCase()}" onclick="selectPetImage('${f}')" title="${f}">
      <img src="petimg://img/${encodeURIComponent(f)}" onerror="this.parentElement.style.display='none'">
      <span>${f}</span>
    </div>
  `).join('');

  const html = `
  <div class="modal-overlay" id="img-picker-modal">
    <div class="modal" style="max-width:650px;">
      <h2>选择宠物图片</h2>
      <p style="color:var(--text-muted);font-size:0.8em;margin-bottom:8px;">图片来自 src/pet_img/ 目录（共 ${images.length} 张）</p>
      <input type="text" id="img-filter-input" placeholder="输入文件名搜索..." oninput="filterImagePicker()"
        style="width:100%;margin-bottom:12px;padding:7px 10px;font-size:0.85em;">
      <div class="img-picker-grid" id="img-picker-grid">${gridHtml}</div>
      <div class="modal-actions">
        <button class="btn btn-secondary" onclick="cancelImagePicker()">取消</button>
      </div>
    </div>
  </div>`;

  getEl('modal-container').innerHTML = html;
}

/** 图片选择器模糊搜索 */
function filterImagePicker(): void {
  const input = getEl<HTMLInputElement>('img-filter-input');
  const kw = (input?.value || '').toLowerCase();
  const items = document.querySelectorAll('#img-picker-grid .img-picker-item');
  let visibleCount = 0;
  items.forEach(item => {
    const name = (item as HTMLElement).dataset.imgName || '';
    if (!kw || name.includes(kw)) {
      (item as HTMLElement).style.display = '';
      visibleCount++;
    } else {
      (item as HTMLElement).style.display = 'none';
    }
  });
  // 更新计数提示
  const countEl = document.getElementById('img-filter-count');
  if (!countEl) {
    const p = document.querySelector('#img-picker-modal p');
    if (p) {
      const span = document.createElement('span');
      span.id = 'img-filter-count';
      span.style.cssText = 'color:var(--text-muted);font-size:0.8em;';
      p.appendChild(span);
    }
  }
  const c = document.getElementById('img-filter-count');
  if (c && kw) c.textContent = ` — 匹配 ${visibleCount} 张`;
  else if (c) c.textContent = '';
}

/** 取消图片选择，恢复宠物表单 */
function cancelImagePicker(): void {
  if (_savedPetFormHtml) {
    getEl('modal-container').innerHTML = _savedPetFormHtml;
    _savedPetFormHtml = '';
    if (Object.keys(_savedPetFormValues).length > 0) {
      restorePetFormValues(_savedPetFormValues);
      _savedPetFormValues = {};
    }
  } else {
    closeModal();
  }
}

/** 在图片选择器中选中一张图片，然后恢复宠物表单 */
function selectPetImage(fileName: string): void {
  _pendingPetImage = fileName;

  // 恢复宠物表单 HTML
  if (_savedPetFormHtml) {
    getEl('modal-container').innerHTML = _savedPetFormHtml;
    _savedPetFormHtml = '';
    // 恢复之前保存的所有表单字段值（innerHTML 不保留 select/input 运行时值）
    if (Object.keys(_savedPetFormValues).length > 0) {
      restorePetFormValues(_savedPetFormValues);
      _savedPetFormValues = {};
    }
  }

  // 更新图片相关字段（覆盖已恢复的 image-data 值）
  getEl<HTMLInputElement>('pet-image-data').value = fileName;
  const imgNameEl = getEl('pet-img-name');
  if (imgNameEl) imgNameEl.textContent = `已选: ${fileName}`;
  // 更新预览图
  const previewContainer = document.querySelector('.pet-img-preview');
  const src = petImageSrc(fileName);
  if (previewContainer) {
    previewContainer.innerHTML = `<img src="${src}" style="max-width:120px;max-height:120px;border-radius:8px;"><br><small>预览: ${fileName}</small>`;
  } else {
    const labelEl = imgNameEl?.parentElement;
    if (labelEl) {
      const div = document.createElement('div');
      div.className = 'pet-img-preview';
      div.innerHTML = `<img src="${src}" style="max-width:120px;max-height:120px;border-radius:8px;"><br><small>预览: ${fileName}</small>`;
      labelEl.parentElement?.appendChild(div);
    }
  }
}

function clearPetImage(): void {
  _pendingPetImage = null;
  getEl('pet-img-name').textContent = '未选择';
  getEl<HTMLInputElement>('pet-image-data').value = '';
  const preview = document.querySelector('.pet-img-preview');
  if (preview) preview.remove();
}

async function savePet(editId: string): Promise<void> {
  const name = getEl<HTMLInputElement>('pet-name').value.trim();
  if (!name) { showPetFormError('请输入宠物名称'); return; }

  const number = getEl<HTMLInputElement>('pet-number').value.trim();
  if (number) {
    const dup = pets.find(p => p.number === number && p.id !== editId);
    if (dup) { showPetFormError(`编号 ${number} 已被「${dup.name}」使用，请修改`); return; }
  }

  const el1 = getEl<HTMLSelectElement>('pet-el1').value as ElementId;
  const el2 = getEl<HTMLSelectElement>('pet-el2').value as ElementId | '';
  const elements: [ElementId] | [ElementId, ElementId] = el2 ? [el1, el2] : [el1];
  const base_stats: BaseStats = {
    hp: +getEl<HTMLInputElement>('pet-hp').value,
    attack: +getEl<HTMLInputElement>('pet-atk').value,
    defense: +getEl<HTMLInputElement>('pet-def').value,
    magic_attack: +getEl<HTMLInputElement>('pet-matk').value,
    magic_defense: +getEl<HTMLInputElement>('pet-mdef').value,
    speed: +getEl<HTMLInputElement>('pet-spd').value,
    total: 0,
  };
  base_stats.total = base_stats.hp + base_stats.attack + base_stats.defense + base_stats.magic_attack + base_stats.magic_defense + base_stats.speed;

  // 图片：优先使用 pending（新选的），否则使用 hidden 字段值（已有的）
  const imageUrl = _pendingPetImage || getEl<HTMLInputElement>('pet-image-data').value || '';
  _pendingPetImage = null;

  const willpowerEl = getEl<HTMLSelectElement>('pet-willpower').value as ElementId | '';
  const pet: Pet = {
    id: editId || uid('pet'),
    number: getEl<HTMLInputElement>('pet-number').value.trim(),
    name, name_en: getEl<HTMLInputElement>('pet-name-en').value.trim(),
    elements, base_stats,
    willpower_element: willpowerEl || null,
    form_stage: getEl<HTMLSelectElement>('pet-form').value,
    form_type: 'normal', skills: [], bloodline_skills: [],
    trait: getEl<HTMLInputElement>('pet-trait').value.trim(),
    description: getEl<HTMLTextAreaElement>('pet-desc').value.trim(),
    image_url: imageUrl,
  };

  if (editId) { const idx = pets.findIndex(p => p.id === editId); if (idx >= 0) pets[idx] = pet; }
  else { pets.push(pet); }

  saveData('pets', pets); closeModal(); renderPetList();
}

function editPet(id: string): void { showPetForm(id); }
function deletePet(id: string): void {
  showConfirm('确定删除吗？', () => {
    pets = pets.filter(p => p.id !== id); saveData('pets', pets); renderPetList();
  });
}

// ===== 技能图鉴 =====

function renderSkillList(): void {
  const container = getEl('skill-list');

  // 初始化系别下拉选项
  const elFilter = getEl<HTMLSelectElement>('sk-filter-element');
  if (elFilter && elFilter.options.length <= 1) {
    ELEMENTS.forEach(e => {
      const opt = document.createElement('option');
      opt.value = e.id;
      opt.textContent = e.name;
      elFilter.appendChild(opt);
    });
    // 恢复之前选中的值
    if (skillFilterElement) elFilter.value = skillFilterElement;
  }

  // 同步 UI 控件状态
  const nameInput = getEl<HTMLInputElement>('sk-filter-name');
  if (nameInput && nameInput.value !== skillFilterName) nameInput.value = skillFilterName;
  const catSelect = getEl<HTMLSelectElement>('sk-filter-category');
  if (catSelect && catSelect.value !== skillFilterCategory) catSelect.value = skillFilterCategory;
  if (elFilter && elFilter.value !== skillFilterElement) elFilter.value = skillFilterElement;

  if (skills.length === 0) {
    container.innerHTML = '<div class="empty">暂无技能数据<br><br>点击"添加技能"开始录入</div>';
    // 隐藏筛选计数
    const countEl = getEl('sk-filter-count');
    if (countEl) countEl.textContent = '';
    return;
  }

  const filtered = getFilteredSkills();

  // 更新计数
  const countEl = getEl('sk-filter-count');
  if (countEl) countEl.textContent = `共 ${filtered.length} / ${skills.length} 个`;

  if (filtered.length === 0) {
    container.innerHTML = '<div class="empty">没有匹配的技能<br><br>请调整筛选条件</div>';
    return;
  }

  container.innerHTML = filtered.map(s => {
    const catLabel = s.category === 'physical' ? '物理' : s.category === 'magical' ? '魔法' : s.category === 'defense' ? '防御' : '状态';
    const tagDisplay = s.tags.map(t => SKILL_TAG_LABELS[t] || t);
    const prioStr = s.priority !== 0 ? (s.priority > 0 ? `先手+${s.priority}` : `先手${s.priority}`) : '';
    return `
    <div class="card skill-card" onclick="editSkill('${s.id}')">
      <div class="card-header">
        <strong>${s.name}</strong>
        <span class="skill-type-badge type-${s.type}">${ELEMENTS.find(e => e.id === s.type)?.name || s.type}</span>
        <span class="skill-cat-badge cat-${s.category}">${catLabel}</span>
      </div>
      <div class="card-body">
        <div>威力:${s.base_power || '-'} 能耗:${s.cost} ${prioStr ? ' ' + prioStr : ''}</div>
        <div class="skill-tags">${tagDisplay.map(t => '<span class="tag">' + t + '</span>').join('')}</div>
        <div class="skill-desc">${s.description}</div>
      </div>
      <button class="btn-sm btn-danger" onclick="event.stopPropagation();deleteSkill('${s.id}')">删除</button>
    </div>`;
  }).join('');
}

function showSkillForm(skillId?: string): void {
  const existing = skillId ? skills.find(s => s.id === skillId) : null;
  const elOptions = ELEMENTS.map(e => `<option value="${e.id}">${e.name}</option>`).join('');

  const html = `
  <div class="modal-overlay" id="skill-modal">
    <div class="modal">
      <h2>${existing ? '编辑技能' : '添加技能'}</h2>
      <div id="sk-form-error" class="form-error" style="display:none;"></div>
      <div class="form-grid">
        <label>技能名<input id="sk-name" value="${existing?.name || ''}"></label>
        <label>属性<select id="sk-type">${elOptions}</select></label>
        <label>类型<select id="sk-cat">
          <option value="physical" ${existing?.category === 'physical' ? 'selected' : ''}>物理</option>
          <option value="magical" ${existing?.category === 'magical' ? 'selected' : ''}>魔法</option>
          <option value="status" ${existing?.category === 'status' ? 'selected' : ''}>状态</option>
          <option value="defense" ${existing?.category === 'defense' ? 'selected' : ''}>防御</option>
        </select></label>
        <label>基础威力<input type="number" id="sk-power" value="${existing?.base_power || 0}" min="0"></label>
        <label>能量消耗<input type="number" id="sk-cost" value="${existing?.cost || 0}" min="0"></label>
        <label>先手值<input type="number" id="sk-priority" value="${existing?.priority ?? 0}" min="-10" max="10"></label>
      </div>
      <h3>技能标签</h3>
      <div class="tag-select" id="sk-tags">
        ${Object.entries(SKILL_TAG_LABELS).map(([tag, label]) => {
          const checked = existing?.tags.includes(tag as SkillTag) ? 'checked' : '';
          return `<label class="tag-check"><input type="checkbox" value="${tag}" ${checked}>${label}</label>`;
        }).join('')}
      </div>
      <label>描述<textarea id="sk-desc" rows="2">${existing?.description || ''}</textarea></label>
      <div class="modal-actions">
        <button class="btn" onclick="saveSkill('${skillId || ''}')">保存</button>
        <button class="btn btn-secondary" onclick="closeModal()">取消</button>
      </div>
    </div>
  </div>`;

  getEl('modal-container').innerHTML = html;
  if (existing) {
    getEl<HTMLSelectElement>('sk-type').value = existing.type;
    getEl<HTMLSelectElement>('sk-cat').value = existing.category;
  }
  // 输入时自动清除错误提示
  getEl<HTMLInputElement>('sk-name').addEventListener('input', () => {
    const err = document.getElementById('sk-form-error');
    if (err) { err.textContent = ''; err.style.display = 'none'; }
  });
}

function showSkillFormError(msg: string): void {
  const el = document.getElementById('sk-form-error');
  if (el) { el.textContent = msg; el.style.display = 'block'; }
}

function saveSkill(editId: string): void {
  const name = getEl<HTMLInputElement>('sk-name').value.trim();
  if (!name) { showSkillFormError('请输入技能名称'); return; }

  const selectedTags = Array.from(document.querySelectorAll('#sk-tags input:checked'))
    .map(el => (el as HTMLInputElement).value as SkillTag);

  const skill: Skill = {
    id: editId || uid('sk'),
    name,
    type: getEl<HTMLSelectElement>('sk-type').value as ElementId,
    category: getEl<HTMLSelectElement>('sk-cat').value as SkillCategory,
    base_power: +getEl<HTMLInputElement>('sk-power').value,
    cost: +getEl<HTMLInputElement>('sk-cost').value,
    priority: +getEl<HTMLInputElement>('sk-priority').value,
    tags: selectedTags,
    description: getEl<HTMLTextAreaElement>('sk-desc').value.trim(),
  };

  if (editId) { const idx = skills.findIndex(s => s.id === editId); if (idx >= 0) skills[idx] = skill; }
  else { skills.push(skill); }

  saveData('skills', skills); closeModal(); renderSkillList();
}

function editSkill(id: string): void { showSkillForm(id); }
function deleteSkill(id: string): void {
  showConfirm('确定删除吗？', () => {
    skills = skills.filter(s => s.id !== id); saveData('skills', skills); renderSkillList();
  });
}

// ===== 自定义性格管理 =====

function showNatureManager(): void {
  const customList = Object.entries(customNatures).map(([name, n]) => `
    <div class="nature-item">
      <span><strong>${name}</strong> — ${STAT_LABELS[n.boost]}↑ ${STAT_LABELS[n.nerf]}↓ (×${n.boost_factor} / ×${n.nerf_factor})</span>
      <button class="btn-sm btn-danger" onclick="deleteCustomNature('${name}')">删除</button>
    </div>
  `).join('') || '<div style="color:var(--text-muted);padding:8px;">暂无自定义性格</div>';

  const statOptions = Object.entries(STAT_LABELS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');

  const html = `
  <div class="modal-overlay" id="nature-modal">
    <div class="modal">
      <h2>自定义性格管理</h2>
      <h3>预设性格（不可删除）</h3>
      <div class="nature-list">
        ${Object.entries(NATURES).map(([name, n]) => `
          <div class="nature-item nature-preset">
            <span><strong>${name}</strong> — ${STAT_LABELS[n.boost]}↑ ${STAT_LABELS[n.nerf]}↓</span>
          </div>
        `).join('')}
      </div>
      <h3>自定义性格</h3>
      <div class="nature-list" id="custom-nature-list">${customList}</div>
      <h3>添加自定义性格</h3>
      <div class="form-grid">
        <label>名称<input id="nc-name" placeholder="如：顽皮"></label>
        <label>增益属性<select id="nc-boost">${statOptions}</select></label>
        <label>减益属性<select id="nc-nerf">${statOptions}</select></label>
      </div>
      <p style="font-size:0.8em;color:var(--text-muted);">增益×1.2，减益×0.9（固定）</p>
      <div class="modal-actions">
        <button class="btn" onclick="saveCustomNature()">添加</button>
        <button class="btn btn-secondary" onclick="closeModal()">关闭</button>
      </div>
    </div>
  </div>`;

  getEl('modal-container').innerHTML = html;
}

function saveCustomNature(): void {
  const name = getEl<HTMLInputElement>('nc-name').value.trim();
  if (!name) { showAlert('请输入性格名称'); return; }
  if (NATURES[name]) { showAlert('名称与预设性格冲突，请换一个'); return; }

  const boost = getEl<HTMLSelectElement>('nc-boost').value as StatKey;
  const nerf = getEl<HTMLSelectElement>('nc-nerf').value as StatKey;
  if (boost === nerf) { showAlert('增益和减益不能是同一属性'); return; }

  customNatures[name] = {
    name,
    boost,
    nerf,
    boost_factor: 1.2,
    nerf_factor: 0.9,
  };
  saveData('custom_natures', customNatures);

  // 刷新 modal 内容
  showNatureManager();

  // 刷新当前页面（如果显示的是能力或伤害计算器）
  const currentTab = document.querySelector('.tab-btn.active');
  if (currentTab) {
    const tabId = (currentTab as HTMLElement).dataset.tab;
    if (tabId === 'ability-calc') renderAbilityCalc();
    if (tabId === 'damage-calc') renderDamageCalc();
  }
}

function deleteCustomNature(name: string): void {
  showConfirm(`确定删除自定义性格「${name}」吗？`, () => {
    delete customNatures[name];
    saveData('custom_natures', customNatures);
    showNatureManager();
    // 刷新当前页面
    const currentTab = document.querySelector('.tab-btn.active');
    if (currentTab) {
      const tabId = (currentTab as HTMLElement).dataset.tab;
      if (tabId === 'ability-calc') renderAbilityCalc();
      if (tabId === 'damage-calc') renderDamageCalc();
    }
  });
}

// ===== 能力计算器 =====

/** 获取能力计算器筛选后的宠物列表 */
function getACFilteredPets(): Pet[] {
  let result = [...pets];

  if (_acFilterName.trim()) {
    const kw = _acFilterName.trim().toLowerCase();
    result = result.filter(p => p.name.toLowerCase().includes(kw));
  }

  if (_acFilterElement) {
    result = result.filter(p => {
      if (Array.isArray(p.elements)) {
        return p.elements.includes(_acFilterElement as ElementId);
      }
      return p.elements === _acFilterElement;
    });
  }

  result.sort((a, b) => {
    let va: number, vb: number;
    if (_acSortKey === 'total') {
      va = totalBaseStats(a);
      vb = totalBaseStats(b);
    } else {
      va = a.base_stats[_acSortKey as keyof BaseStats] ?? 0;
      vb = b.base_stats[_acSortKey as keyof BaseStats] ?? 0;
    }
    return _acSortDesc ? vb - va : va - vb;
  });

  return result;
}

/** 能力计算器搜索宠物：输入时显示下拉建议 */
function acSearchPet(): void {
  const input = getEl<HTMLInputElement>('ac-pet-search');
  const suggestions = getEl('ac-suggestions');
  if (!input || !suggestions) return;

  const kw = input.value.trim();
  _acFilterName = kw;
  const filtered = getACFilteredPets().slice(0, 15);
  _acSuggestIdx = -1;

  if (!kw || kw.length === 0 || filtered.length === 0) {
    if (!kw || kw.length === 0) {
      suggestions.innerHTML = '';
      suggestions.style.display = 'none';
    } else {
      suggestions.innerHTML = '<div class="dc-suggest-empty">无匹配宠物</div>';
      suggestions.style.display = 'block';
    }
    return;
  }

  suggestions.innerHTML = filtered.map((p, i) => {
    const els = Array.isArray(p.elements) ? p.elements.map(e => ELEMENTS.find(el => el.id === e)?.name || e).join('/') : '';
    const total = totalBaseStats(p);
    return `<div class="dc-suggest-item" data-index="${i}" data-pet-id="${p.id}" onclick="acSelectPet('${p.id}')">
      <span class="dc-suggest-name">${p.name}</span>
      <span class="dc-suggest-num">${p.number || ''}</span>
      <span class="dc-suggest-els">${els}</span>
      <span class="dc-suggest-num" style="margin-left:auto;">总和${total}</span>
    </div>`;
  }).join('');
  suggestions.style.display = 'block';
}

/** 能力计算器选中宠物 */
function acSelectPet(petId: string): void {
  const pet = pets.find(p => p.id === petId);
  if (!pet) return;

  getEl<HTMLInputElement>('ac-pet').value = petId;
  const input = getEl<HTMLInputElement>('ac-pet-search');
  if (input) input.value = pet.name;

  const selectedDiv = getEl('ac-pet-selected');
  const els = Array.isArray(pet.elements) ? pet.elements.map(e => ELEMENTS.find(el => el.id === e)?.name || e).join(' / ') : '';
  if (selectedDiv) {
    selectedDiv.innerHTML = `<span class="dc-selected-badge">${pet.name} <small>${pet.number || ''} ${els}</small></span><button class="btn-sm btn-danger" onclick="acClearPet()" style="font-size:0.65em;padding:2px 6px;">×</button>`;
  }

  const suggestions = getEl('ac-suggestions');
  if (suggestions) { suggestions.innerHTML = ''; suggestions.style.display = 'none'; }

  autoCalcAbility();
}

/** 能力计算器清除宠物选择 */
function acClearPet(): void {
  getEl<HTMLInputElement>('ac-pet').value = '';
  const input = getEl<HTMLInputElement>('ac-pet-search');
  if (input) input.value = '';
  const selectedDiv = getEl('ac-pet-selected');
  if (selectedDiv) selectedDiv.innerHTML = '';
  const suggestions = getEl('ac-suggestions');
  if (suggestions) { suggestions.innerHTML = ''; suggestions.style.display = 'none'; }
  _acFilterName = '';
  autoCalcAbility();
}

/** 能力计算器键盘导航 */
function acPetKeydown(e: KeyboardEvent): void {
  const suggestions = getEl('ac-suggestions');
  const items = suggestions?.querySelectorAll('.dc-suggest-item');
  if (!items || items.length === 0) return;

  if (e.key === 'ArrowDown') {
    e.preventDefault();
    _acSuggestIdx = Math.min(_acSuggestIdx + 1, items.length - 1);
    items.forEach((item, i) => (item as HTMLElement).classList.toggle('dc-suggest-active', i === _acSuggestIdx));
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    _acSuggestIdx = Math.max(_acSuggestIdx - 1, 0);
    items.forEach((item, i) => (item as HTMLElement).classList.toggle('dc-suggest-active', i === _acSuggestIdx));
  } else if (e.key === 'Enter') {
    e.preventDefault();
    const idx = _acSuggestIdx;
    if (idx >= 0 && idx < items.length) {
      const petId = (items[idx] as HTMLElement).dataset.petId!;
      acSelectPet(petId);
    }
  } else if (e.key === 'Escape') {
    if (suggestions) suggestions.style.display = 'none';
  }
}

/** 能力计算器点击外部关闭下拉 */
function acPetBlur(): void {
  setTimeout(() => {
    const suggestions = getEl('ac-suggestions');
    if (suggestions) suggestions.style.display = 'none';
  }, 150);
}

/** 能力计算器筛选条件变更时重新搜索 */
function acUpdateFilter(): void {
  const elSelect = getEl<HTMLSelectElement>('ac-filter-element');
  const sortSelect = getEl<HTMLSelectElement>('ac-filter-sort');
  const orderBtn = getEl('ac-filter-order');

  if (elSelect) _acFilterElement = elSelect.value;
  if (sortSelect) _acSortKey = sortSelect.value;
  if (orderBtn) orderBtn.textContent = _acSortDesc ? '↓ 降序' : '↑ 升序';

  // 重新搜索
  acSearchPet();
}

/** 点击排序按钮切换升降序 */
function acToggleSortOrder(): void {
  _acSortDesc = !_acSortDesc;
  const orderBtn = getEl('ac-filter-order');
  if (orderBtn) orderBtn.textContent = _acSortDesc ? '↓ 降序' : '↑ 升序';
  acSearchPet();
}

function renderAbilityCalc(): void {
  try {
    const statOptions = Object.entries(STAT_LABELS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');

    // 构建系别筛选选项
    const elementFilterOptions = ELEMENTS.map(e => `<option value="${e.id}"${_acFilterElement === e.id ? ' selected' : ''}>${e.name}</option>`).join('');
    const sortOptions = [
      { k: 'total', v: '种族值和' },
      { k: 'hp', v: 'HP' },
      { k: 'attack', v: '攻击' },
      { k: 'defense', v: '防御' },
      { k: 'magic_attack', v: '魔攻' },
      { k: 'magic_defense', v: '魔防' },
      { k: 'speed', v: '速度' },
    ].map(({ k, v }) => `<option value="${k}"${_acSortKey === k ? ' selected' : ''}>${v}</option>`).join('');
    const orderLabel = _acSortDesc ? '↓ 降序' : '↑ 升序';

    getEl('ability-calc-content').innerHTML = `
    <div class="calc-panel">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <h3 style="margin:0;">能力值计算器</h3>
        <button class="btn-sm btn-secondary" onclick="showNatureManager()">管理性格</button>
      </div>
      <div class="form-grid">
        <div class="ac-pet-picker">
          <label>选择宠物</label>
          <input type="text" id="ac-pet-search" placeholder="输入宠物名搜索..." autocomplete="off"
            oninput="acSearchPet()" onkeydown="acPetKeydown(event)" onblur="acPetBlur()">
          <div class="dc-suggestions" id="ac-suggestions"></div>
          <input type="hidden" id="ac-pet" value="">
          <div id="ac-pet-selected" class="dc-pet-selected"></div>
        </div>
        <div>
          <label style="display:block;font-size:0.8em;color:var(--text-secondary);margin-bottom:4px;">筛选条件</label>
          <div class="ac-filter-bar">
            <select id="ac-filter-element" onchange="acUpdateFilter()">
              <option value="">全部系别</option>
              ${elementFilterOptions}
            </select>
            <select id="ac-filter-sort" onchange="acUpdateFilter()">
              ${sortOptions}
            </select>
            <button id="ac-filter-order" class="btn-sm btn-secondary" onclick="acToggleSortOrder()">${orderLabel}</button>
          </div>
        </div>
      </div>
      <div class="form-grid">
        <label>等级<input type="number" id="ac-level" value="60" min="1" max="100"></label>
        <label>性格<select id="ac-nature">${natureOptions()}</select></label>
      </div>
      <h3>天分 (最多3项，0-10，默认10)</h3>
      <div class="form-grid" id="ac-talent-area">
        <div class="talent-row"><label>天分属性<select class="ac-tal-stat">${statOptions}</select></label><label>值<input type="number" class="ac-tal-val" value="10" min="0" max="10"></label><button class="btn-sm btn-danger" onclick="this.parentElement.remove();autoCalcAbility()">×</button></div>
      </div>
      <button class="btn-sm btn-secondary" onclick="addTalentRow()">+ 添加天分</button>
      <br><br>
      <button class="btn" onclick="calcAbility()">计算能力值</button>
      <div id="ac-result" class="result-panel"></div>
    </div>`;

    // 实时计算监听器
    getEl('ac-level').addEventListener('input', autoCalcAbility);
    getEl('ac-nature').addEventListener('change', autoCalcAbility);
    document.querySelector('#ac-talent-area')?.addEventListener('input', autoCalcAbility);
    document.querySelector('#ac-talent-area')?.addEventListener('change', autoCalcAbility);
  } catch (e) {
    console.error('renderAbilityCalc error:', e);
    getEl('ability-calc-content').innerHTML = `<div class="calc-panel" style="color:var(--danger);">能力计算器加载失败: ${e}</div>`;
  }
}

function addTalentRow(): void {
  const area = getEl('ac-talent-area');
  if (area.children.length >= 3) { showAlert('最多3项天分'); return; }
  const defaultStats = ['hp', 'attack', 'defense'];
  const defaultStat = defaultStats[area.children.length] || 'hp';
  const statOptions = Object.entries(STAT_LABELS).map(([k, v]) => `<option value="${k}"${k === defaultStat ? ' selected' : ''}>${v}</option>`).join('');
  const div = document.createElement('div');
  div.className = 'talent-row';
  div.innerHTML = `<label>天分属性<select class="ac-tal-stat">${statOptions}</select></label><label>值<input type="number" class="ac-tal-val" value="10" min="0" max="10"></label><button class="btn-sm btn-danger" onclick="this.parentElement.remove();autoCalcAbility()">×</button>`;
  area.appendChild(div);
  // 给新行加监听
  const newSelect = div.querySelector('.ac-tal-stat') as HTMLSelectElement;
  const newInput = div.querySelector('.ac-tal-val') as HTMLInputElement;
  if (newSelect) newSelect.addEventListener('change', autoCalcAbility);
  if (newInput) newInput.addEventListener('input', autoCalcAbility);
}

function collectTalent(): TalentConfig {
  const talent: TalentConfig = {};
  document.querySelectorAll('#ac-talent-area .talent-row').forEach(row => {
    const stat = (row.querySelector('.ac-tal-stat') as HTMLSelectElement)?.value as StatKey;
    const val = parseInt((row.querySelector('.ac-tal-val') as HTMLInputElement)?.value || '0');
    if (stat) talent[stat] = val;
  });
  return talent;
}

function autoCalcAbility(): void { calcAbility(true); }

function calcAbility(silent?: boolean): void {
  const petId = getEl<HTMLSelectElement>('ac-pet')?.value;
  const pet = pets.find(p => p.id === petId);
  if (!pet) {
    if (!silent) showAlert('请选择宠物');
    return;
  }
  const level = +getEl<HTMLInputElement>('ac-level').value;
  const natureName = getEl<HTMLSelectElement>('ac-nature').value;
  const nature = getAllNatures()[natureName];
  if (!nature) return;
  const talent = collectTalent();

  const stats = calcAllStats(pet.base_stats, nature, level, talent);

  let talentStr = Object.entries(talent).map(([k, v]) => STAT_LABELS[k as StatKey] + ':' + v).join(', ') || '无';

  getEl('ac-result').innerHTML = `
  <h3>${pet.name} 能力值 (Lv.${level} ${natureName} 天分:${talentStr})</h3>
  <table class="stat-table">
    <tr><th>属性</th><th>种族值</th><th>天分</th><th>能力值</th><th>性格</th></tr>
    ${(['hp','attack','defense','magic_attack','magic_defense','speed'] as StatKey[]).map(k => `
    <tr>
      <td>${STAT_LABELS[k]}</td>
      <td>${pet.base_stats[k]}</td>
      <td>${getTalentVal(talent, k)}</td>
      <td class="stat-val">${stats[k]}</td>
      <td>×${getNatureModifier(nature, k)}</td>
    </tr>`).join('')}
  </table>`;
}

// ===== 伤害计算器（完全重设计） =====

// 宠物配置持久化: { [pet_id]: { nature: string, talent: TalentConfig } }
interface DCPetSavedConfig { nature: string; talent: TalentConfig; }
type DCPetConfigStore = Record<string, DCPetSavedConfig>;

// 伤害计算器中的队伍选择状态 (-1 表示不使用队伍)
let _dcTeamIndex: Record<string, number> = { atk: -1, def: -1 };

// 伤害计算器技能筛选状态（每侧独立）
let _dcSkillFilterName: Record<string, string> = { atk: '', def: '' };
let _dcSkillFilterCategory: Record<string, string> = { atk: '', def: '' };
let _dcSkillFilterElement: Record<string, string> = { atk: '', def: '' };

// 伤害计算器最近使用宠物 (FIFO, max 5 per side)
let _dcRecentPets: Record<string, string[]> = { atk: [], def: [] };

function loadDCPetConfigs(): DCPetConfigStore {
  return loadData<DCPetConfigStore>('dc_pet_configs', {});
}
function saveDCPetConfigs(store: DCPetConfigStore): void {
  saveData('dc_pet_configs', store);
}

function loadDCRecentPets(): void {
  _dcRecentPets = loadData<Record<string, string[]>>('dc_recent_pets', { atk: [], def: [] });
}
function saveDCRecentPets(): void {
  saveData('dc_recent_pets', _dcRecentPets);
}

/** 保存单侧当前的 性格+天分 到 localStorage */
function saveSideConfig(side: 'atk' | 'def'): void {
  const petId = getEl<HTMLInputElement>(`dc-${side}-pet`).value;
  if (!petId) return;
  const nature = getEl<HTMLSelectElement>(`dc-${side}-nature`).value;
  const talent = collectDCTalent(side);
  const store = loadDCPetConfigs();
  store[petId] = { nature, talent };
  saveDCPetConfigs(store);
}

/** 为指定侧恢复已保存的 性格+天分 */
function restoreSideConfig(side: 'atk' | 'def', petId: string): void {
  const store = loadDCPetConfigs();
  const saved = store[petId];
  if (!saved) return;

  // 恢复性格
  const natureSelect = getEl<HTMLSelectElement>(`dc-${side}-nature`);
  if (natureSelect && saved.nature) {
    // 确保该性格存在（可能被用户删除了自定义性格）
    if (getAllNatures()[saved.nature]) {
      natureSelect.value = saved.nature;
    }
  }

  // 恢复天分
  const talent = saved.talent;
  if (talent && Object.keys(talent).length > 0) {
    setDCTalentRows(side, talent);
  }
}

/** 清空并重建天分行 */
function setDCTalentRows(side: 'atk' | 'def', talent: TalentConfig): void {
  const areaId = side === 'atk' ? 'dc-atk-talent-area' : 'dc-def-talent-area';
  const area = getEl(areaId);
  area.innerHTML = '';

  const statOptions = Object.entries(STAT_LABELS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
  const cls = side === 'atk' ? 'dc-atk' : 'dc-def';

  for (const [stat, val] of Object.entries(talent)) {
    const sel = (s: string) => s === stat ? ' selected' : '';
    const div = document.createElement('div');
    div.className = 'talent-row';
    div.innerHTML = `<select class="${cls}-tal-stat">${Object.entries(STAT_LABELS).map(([k, v]) => `<option value="${k}"${sel(k)}>${v}</option>`).join('')}</select><input type="number" class="${cls}-tal-val" value="${val}" min="0" max="10"><button class="btn-sm btn-danger" onclick="this.parentElement.remove();autoUpdateDC()">×</button>`;
    area.appendChild(div);
  }

  // 绑定事件
  area.querySelectorAll('select').forEach(s => s.addEventListener('change', autoUpdateDC));
  area.querySelectorAll('input').forEach(i => i.addEventListener('input', autoUpdateDC));
}

// ===== 宠物搜索选择器 =====

// 能力计算器筛选状态
let _acFilterName: string = '';
let _acFilterElement: string = '';
let _acSortKey: string = 'total';
let _acSortDesc: boolean = true;
let _acSuggestIdx: number = -1;

/** 当前高亮的候选项索引（用于键盘导航） */
let _dcSuggestIdx: Record<string, number> = {};

/** 搜索宠物：输入时显示下拉建议 */
function dcSearchPet(side: 'atk' | 'def'): void {
  const input = getEl<HTMLInputElement>(`dc-${side}-pet-search`);
  const suggestions = getEl(`dc-${side}-suggestions`);
  const kw = input.value.trim().toLowerCase();

  if (!kw || kw.length === 0) {
    suggestions.innerHTML = '';
    suggestions.style.display = 'none';
    return;
  }

  const matches = pets.filter(p => p.name.toLowerCase().includes(kw)).slice(0, 12);
  if (matches.length === 0) {
    suggestions.innerHTML = '<div class="dc-suggest-empty">无匹配宠物</div>';
    suggestions.style.display = 'block';
    return;
  }

  _dcSuggestIdx[side] = -1;
  suggestions.innerHTML = matches.map((p, i) => {
    const els = Array.isArray(p.elements) ? p.elements.map(e => ELEMENTS.find(el => el.id === e)?.name || e).join('/') : '';
    return `<div class="dc-suggest-item" data-index="${i}" data-pet-id="${p.id}" onclick="dcSelectPet('${side}', '${p.id}')">
      <span class="dc-suggest-name">${p.name}</span>
      <span class="dc-suggest-num">${p.number || ''}</span>
      <span class="dc-suggest-els">${els}</span>
    </div>`;
  }).join('');
  suggestions.style.display = 'block';
}

/** 选中宠物 */
function dcSelectPet(side: 'atk' | 'def', petId: string): void {
  const pet = pets.find(p => p.id === petId);
  if (!pet) return;

  // 设置隐藏值
  getEl<HTMLInputElement>(`dc-${side}-pet`).value = petId;

  // 更新搜索输入框显示
  const input = getEl<HTMLInputElement>(`dc-${side}-pet-search`);
  input.value = pet.name;

  // 显示已选标签
  const selectedDiv = getEl(`dc-${side}-pet-selected`);
  const els = Array.isArray(pet.elements) ? pet.elements.map(e => ELEMENTS.find(el => el.id === e)?.name || e).join(' / ') : '';
  selectedDiv.innerHTML = `<span class="dc-selected-badge">${pet.name} <small>${pet.number || ''} ${els}</small></span><button class="btn-sm btn-danger" onclick="dcClearPet('${side}')" style="font-size:0.65em;padding:2px 6px;">×</button>`;

  // 关闭下拉
  const suggestions = getEl(`dc-${side}-suggestions`);
  suggestions.innerHTML = '';
  suggestions.style.display = 'none';

  // 恢复已保存配置
  restoreSideConfig(side, petId);

  // 添加到最近使用
  dcAddRecentPet(side, petId);

  // 更新技能下拉（非队伍模式：显示全部技能）
  updateDCSkillSelect(side);

  // 更新预览
  autoUpdateDC();
}

/** 清除宠物选择 */
function dcClearPet(side: 'atk' | 'def'): void {
  getEl<HTMLInputElement>(`dc-${side}-pet`).value = '';
  const searchEl = getEl(`dc-${side}-pet-search`);
  if (searchEl) {
    if (searchEl.tagName === 'SELECT') {
      (searchEl as HTMLSelectElement).value = '';
    } else {
      (searchEl as HTMLInputElement).value = '';
    }
  }
  getEl(`dc-${side}-pet-selected`).innerHTML = '';
  // 重置技能下拉
  updateDCSkillSelect(side);
  // 刷新最近宠物显示
  refreshDCRecentPets(side);
  autoUpdateDC();
}

/** 添加最近使用的宠物 (FIFO, max 5) */
function dcAddRecentPet(side: 'atk' | 'def', petId: string): void {
  if (!petId) return;
  // 去重
  _dcRecentPets[side] = _dcRecentPets[side].filter(id => id !== petId);
  // 加到最前
  _dcRecentPets[side].unshift(petId);
  // 限制5个
  if (_dcRecentPets[side].length > 5) _dcRecentPets[side] = _dcRecentPets[side].slice(0, 5);
  saveDCRecentPets();
  refreshDCRecentPets(side);
}

/** 移除单个最近宠物 */
function dcRemoveRecentPet(side: 'atk' | 'def', petId: string): void {
  _dcRecentPets[side] = _dcRecentPets[side].filter(id => id !== petId);
  saveDCRecentPets();
  refreshDCRecentPets(side);
}

/** 刷新最近宠物显示 */
function refreshDCRecentPets(side: 'atk' | 'def'): void {
  const area = getEl(`dc-${side}-recent`);
  if (!area) return;
  area.innerHTML = renderDCRecentPets(side);
}

/** 渲染最近宠物 chips */
function renderDCRecentPets(side: 'atk' | 'def'): string {
  const recentIds = _dcRecentPets[side] || [];
  const existingPets = recentIds.map(id => pets.find(p => p.id === id)).filter(Boolean) as Pet[];
  if (existingPets.length === 0) return '';
  return `<div class="dc-recent-pets">
    <span class="dc-recent-label">最近:</span>
    ${existingPets.map(p => {
      const els = Array.isArray(p.elements) ? p.elements.map(e => ELEMENTS.find(el => el.id === e)?.name || e).join('/') : '';
      return `<span class="dc-recent-chip" onclick="dcSelectPet('${side}', '${p.id}')" title="${p.name} ${els}">
        ${p.name}<small>${els}</small>
      </span>
      <span class="dc-recent-remove" onclick="event.stopPropagation();dcRemoveRecentPet('${side}','${p.id}')" title="移除">×</span>`;
    }).join('')}
  </div>`;
}

/** 键盘导航 */
function dcPetKeydown(side: 'atk' | 'def', e: KeyboardEvent): void {
  const suggestions = getEl(`dc-${side}-suggestions`);
  const items = suggestions.querySelectorAll('.dc-suggest-item');
  if (items.length === 0) return;

  if (e.key === 'ArrowDown') {
    e.preventDefault();
    _dcSuggestIdx[side] = Math.min(_dcSuggestIdx[side] + 1, items.length - 1);
    updateSuggestHighlight(side, items);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    _dcSuggestIdx[side] = Math.max(_dcSuggestIdx[side] - 1, 0);
    updateSuggestHighlight(side, items);
  } else if (e.key === 'Enter') {
    e.preventDefault();
    const idx = _dcSuggestIdx[side];
    if (idx >= 0 && idx < items.length) {
      const petId = (items[idx] as HTMLElement).dataset.petId!;
      dcSelectPet(side, petId);
    }
  } else if (e.key === 'Escape') {
    suggestions.style.display = 'none';
  }
}

function updateSuggestHighlight(side: string, items: NodeListOf<Element>): void {
  items.forEach((item, i) => {
    (item as HTMLElement).classList.toggle('dc-suggest-active', i === _dcSuggestIdx[side]);
  });
}

/** 点击外部关闭下拉 */
function dcPetBlur(side: 'atk' | 'def'): void {
  // 延迟关闭，让 onclick 有机会触发
  setTimeout(() => {
    const suggestions = getEl(`dc-${side}-suggestions`);
    if (suggestions) suggestions.style.display = 'none';
  }, 150);
}

// ===== 队伍选择集成 =====

/** 渲染宠物选取器内容（模糊搜索 或 队伍下拉） */
function renderDCPetPickerContent(side: 'atk' | 'def'): string {
  const teamIdx = _dcTeamIndex[side];
  const hasTeam = teamIdx >= 0 && teamIdx < teams.length;
  const teamPets = hasTeam ? teams[teamIdx].pets.filter(s => s !== null) : [];

  let html = '';
  if (hasTeam && teamPets.length > 0) {
    // 队伍模式：下拉选择框
    const opts = teamPets.map(s => {
      const p = getPetById(s!.pet_id);
      const label = p ? `${p.name} (${p.number || ''})` : '未知宠物';
      return `<option value="${s!.pet_id}">${label}</option>`;
    }).join('');
    html = `<select id="dc-${side}-pet-search" onchange="dcSelectTeamPet('${side}', this.value)" style="width:100%">
      <option value="">-- 选择队伍中的宠物 --</option>
      ${opts}
    </select>`;
  } else {
    // 模糊搜索模式
    html = `<input type="text" id="dc-${side}-pet-search" placeholder="输入宠物名搜索..." autocomplete="off"
      oninput="dcSearchPet('${side}')" onkeydown="dcPetKeydown('${side}', event)" onblur="dcPetBlur('${side}')">
    <div class="dc-suggestions" id="dc-${side}-suggestions"></div>`;
  }
  // 最近使用的宠物（两侧模式共用）
  html += `<div id="dc-${side}-recent">${renderDCRecentPets(side)}</div>`;
  return html;
}

/** 选择队伍 */
function dcSelectTeam(side: 'atk' | 'def'): void {
  const sel = getEl<HTMLSelectElement>(`dc-${side}-team`);
  if (!sel) return;
  const newIdx = parseInt(sel.value);
  _dcTeamIndex[side] = newIdx;

  // 清除当前选中的宠物
  dcClearPet(side);

  // 重新渲染宠物选取器
  refreshDCPetPicker(side);
}

/** 刷新宠物选取器DOM */
function refreshDCPetPicker(side: 'atk' | 'def'): void {
  const area = getEl(`dc-${side}-pet-picker-area`);
  if (area) area.innerHTML = renderDCPetPickerContent(side);
}

/** 从队伍下拉框选中宠物 */
function dcSelectTeamPet(side: 'atk' | 'def', petId: string): void {
  if (!petId) return;
  const teamIdx = _dcTeamIndex[side];
  if (teamIdx < 0 || teamIdx >= teams.length) return;

  const pet = getPetById(petId);
  if (!pet) return;

  // 设置隐藏值
  getEl<HTMLInputElement>(`dc-${side}-pet`).value = petId;

  // 显示已选标签
  const selectedDiv = getEl(`dc-${side}-pet-selected`);
  const els = Array.isArray(pet.elements) ? pet.elements.map(e => ELEMENTS.find(el => el.id === e)?.name || e).join(' / ') : '';
  selectedDiv.innerHTML = `<span class="dc-selected-badge">${pet.name} <small>${pet.number || ''} ${els}</small></span><button class="btn-sm btn-danger" onclick="dcClearPet('${side}')" style="font-size:0.65em;padding:2px 6px;">×</button>`;

  // 从队伍配置恢复 性格+天分+愿力
  restoreConfigFromTeam(side, petId);

  // 添加到最近使用
  dcAddRecentPet(side, petId);

  // 更新技能下拉：只显示队伍中配置的技能
  updateDCSkillSelect(side);

  autoUpdateDC();
}

/** 从队伍配置恢复性格和天分 */
function restoreConfigFromTeam(side: 'atk' | 'def', petId: string): void {
  const teamIdx = _dcTeamIndex[side];
  if (teamIdx < 0 || teamIdx >= teams.length) return;
  const team = teams[teamIdx];
  const slot = team.pets.find(s => s && s.pet_id === petId);
  if (!slot) return;

  // 恢复性格
  const natureSelect = getEl<HTMLSelectElement>(`dc-${side}-nature`);
  if (natureSelect && slot.nature) {
    const allNatures = getAllNatures();
    if (allNatures[slot.nature]) {
      natureSelect.value = slot.nature;
    }
  }

  // 恢复天分
  if (slot.talent && Object.keys(slot.talent).length > 0) {
    setDCTalentRows(side, slot.talent);
  } else {
    // 清空天分区域并加一个默认行
    const areaId = side === 'atk' ? 'dc-atk-talent-area' : 'dc-def-talent-area';
    const area = getEl(areaId);
    if (area) area.innerHTML = '';
    // 不加默认行 - 保持队伍配置
  }
}

/** 渲染队伍信息在能力值面板下方（显示来自哪个队伍） */
function renderDCTeamInfo(side: 'atk' | 'def'): string {
  const teamIdx = _dcTeamIndex[side];
  if (teamIdx < 0 || teamIdx >= teams.length) return '';
  const team = teams[teamIdx];
  return `<div style="font-size:0.7em;color:var(--accent2);margin-top:6px;text-align:center">📋 ${team.name}</div>`;
}

/** 获取某侧对应的技能下拉选项（含技能筛选） */
function getDCSkillOptions(side: 'atk' | 'def'): string {
  const teamIdx = _dcTeamIndex[side];
  const hasTeam = teamIdx >= 0 && teamIdx < teams.length;

  // 第一步：获取候选技能列表
  let candidates: Skill[];
  if (!hasTeam) {
    // 不使用队伍：显示所有技能
    candidates = [...skills];
  } else {
    // 使用队伍：获取该侧已选宠物的队伍技能
    const petId = getEl<HTMLInputElement>(`dc-${side}-pet`)?.value;
    if (!petId) return '<option value="">-- 请先选择队伍宠物 --</option>';
    const team = teams[teamIdx];
    const slot = team.pets.find(s => s && s.pet_id === petId);
    if (!slot || !slot.skills) return '<option value="">-- 该宠物未配置技能 --</option>';
    const teamSkillIds = slot.skills.filter(Boolean);
    if (teamSkillIds.length === 0) return '<option value="">-- 该宠物未配置技能 --</option>';
    candidates = teamSkillIds.map(sid => getSkillById(sid)).filter(Boolean) as Skill[];
  }

  // 第二步：应用技能筛选（类别 + 属性 + 名称模糊）
  const filterName = (_dcSkillFilterName[side] || '').trim().toLowerCase();
  const filterCategory = _dcSkillFilterCategory[side] || '';
  const filterElement = _dcSkillFilterElement[side] || '';

  if (filterName) candidates = candidates.filter(s => s.name.toLowerCase().includes(filterName));
  if (filterCategory) candidates = candidates.filter(s => s.category === filterCategory);
  if (filterElement) candidates = candidates.filter(s => s.type === filterElement);

  if (candidates.length === 0) return '<option value="">-- 无匹配技能 --</option>';

  return candidates.map(s =>
    `<option value="${s.id}">${s.name} [${ELEMENTS.find(e => e.id === s.type)?.name}] ${s.base_power}威</option>`
  ).join('');
}

/** 动态更新某侧对应的技能下拉框 */
function updateDCSkillSelect(side: 'atk' | 'def'): void {
  const selectId = side === 'atk' ? 'dc-skill' : 'dc-def-skill';
  const sel = getEl<HTMLSelectElement>(selectId);
  if (!sel) return;
  const currentVal = sel.value;
  sel.innerHTML = getDCSkillOptions(side);
  // 尝试恢复之前选中的值
  if (currentVal && sel.querySelector(`option[value="${currentVal}"]`)) {
    sel.value = currentVal;
  }
}

function renderDamageCalc(): void {
  // 加载最近使用宠物
  loadDCRecentPets();

  const allSkillOptions = skills.map(s => `<option value="${s.id}">${s.name} [${ELEMENTS.find(e => e.id === s.type)?.name}]</option>`).join('');
  const statOptions = Object.entries(STAT_LABELS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');

  // 宠物搜索选择器 HTML 模板 - 现在是动态容器
  const petPickerHtml = (side: 'atk' | 'def'): string => {
    const teamIdx = _dcTeamIndex[side];
    const hasTeam = teamIdx >= 0 && teamIdx < teams.length;
    const teamPets = hasTeam ? teams[teamIdx].pets.filter(s => s !== null) : [];

    return `
    <div class="dc-pet-picker">
      <label>选择队伍
        <select id="dc-${side}-team" onchange="dcSelectTeam('${side}')" style="width:100%;margin-bottom:6px;">
          <option value="-1"${!hasTeam ? ' selected' : ''}>不使用队伍</option>
          ${teams.map((t, i) => {
            const cnt = t.pets.filter(s => s !== null).length;
            return `<option value="${i}"${teamIdx === i ? ' selected' : ''}${cnt === 0 ? ' disabled' : ''}>${t.name} (${cnt}/6)</option>`;
          }).join('')}
        </select>
      </label>
      <label>宠物</label>
      <div id="dc-${side}-pet-picker-area">${renderDCPetPickerContent(side)}</div>
      <input type="hidden" id="dc-${side}-pet" value="">
      <div class="dc-pet-selected" id="dc-${side}-pet-selected"></div>
    </div>`;
  };

  getEl('damage-calc-content').innerHTML = `
  <div class="calc-panel">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
      <h3 style="margin:0;">伤害计算器</h3>
      <button class="btn-sm btn-secondary" onclick="showNatureManager()">管理性格</button>
    </div>

    <!-- 三栏顶部：攻击方 | 伤害结果 | 防御方 -->
    <div class="dc-top-row">
      <!-- 攻击方 -->
      <div class="dc-column dc-atk-col">
        <h4>⚔ 攻击方</h4>
        <div id="dc-atk-img" class="dc-pet-img"></div>
        ${petPickerHtml('atk')}
        <label>性格<select id="dc-atk-nature">${natureOptions()}</select></label>
        <label>等级<input type="number" id="dc-atk-level" value="60" min="1" max="100"></label>
        <div class="dc-talent-section">
          <h5>天分 <button class="btn-sm btn-secondary" onclick="addDCTalentRow('atk')" style="font-size:0.7em;">+</button></h5>
          <div class="dc-talent-rows" id="dc-atk-talent-area">
            <div class="talent-row"><select class="dc-atk-tal-stat">${statOptions}</select><input type="number" class="dc-atk-tal-val" value="10" min="0" max="10"><button class="btn-sm btn-danger" onclick="this.parentElement.remove();autoUpdateDC()">×</button></div>
          </div>
        </div>
        <div class="dc-stats-box" id="dc-atk-stats">
          <div class="stat-mini">搜索并选择宠物后显示能力值</div>
        </div>
      </div>

      <!-- 伤害结果 -->
      <div class="dc-column dc-result-col">
        <h4>💥 伤害结果</h4>
        <div class="dc-result-placeholder" id="dc-result-display">
          <div style="color:var(--text-muted);text-align:center;padding:20px;">
            选择攻击方/防御方和技能后<br>点击「计算伤害」
          </div>
        </div>
      </div>

      <!-- 防御方 -->
      <div class="dc-column dc-def-col">
        <h4>🛡 防御方</h4>
        <div id="dc-def-img" class="dc-pet-img"></div>
        ${petPickerHtml('def')}
        <label>性格<select id="dc-def-nature">${natureOptions()}</select></label>
        <label>等级<input type="number" id="dc-def-level" value="60" min="1" max="100"></label>
        <div class="dc-talent-section">
          <h5>天分 <button class="btn-sm btn-secondary" onclick="addDCTalentRow('def')" style="font-size:0.7em;">+</button></h5>
          <div class="dc-talent-rows" id="dc-def-talent-area">
            <div class="talent-row"><select class="dc-def-tal-stat">${statOptions}</select><input type="number" class="dc-def-tal-val" value="10" min="0" max="10"><button class="btn-sm btn-danger" onclick="this.parentElement.remove();autoUpdateDC()">×</button></div>
          </div>
        </div>
        <div class="dc-stats-box" id="dc-def-stats">
          <div class="stat-mini">搜索并选择宠物后显示能力值</div>
        </div>
      </div>
    </div>

    <!-- 参数栏 -->
    <div class="dc-param-bar">
      <label>基础威力倍数 <input type="number" id="dc-counter-mult" value="1.0" min="0.1" step="0.1" style="width:70px;"></label>
      <label>固定威力加成 <input type="number" id="dc-fixed" value="0" min="0" step="1" style="width:70px;"></label>
      <label>威力乘区 <input type="number" id="dc-mult" value="1.0" min="0.01" step="0.01" style="width:80px;"></label>
      <span class="param-sep">|</span>
      <label>攻击提升% <input type="number" id="dc-atk-boost" value="0" min="0" step="10" style="width:65px;"></label>
      <label>攻击降低% <input type="number" id="dc-atk-debuff" value="0" min="0" step="10" style="width:65px;"></label>
      <label>防御提升% <input type="number" id="dc-def-boost" value="0" min="0" step="10" style="width:65px;"></label>
      <label>防御降低% <input type="number" id="dc-def-debuff" value="0" min="0" step="10" style="width:65px;"></label>
      <button class="btn btn-primary" onclick="calcDamageUI()" style="margin-left:12px;">计算伤害</button>
    </div>

    <!-- 三栏底部：攻击方技能 | 计算步骤 | 防御方技能 -->
    <div class="dc-bottom-row">
      <!-- 攻击方技能 -->
      <div class="dc-column">
        <h4>攻击方技能</h4>
        <div class="dc-skill-filter">
          <input type="text" id="dc-atk-skill-filter-name" placeholder="搜索技能..." style="width:100%;padding:3px 6px;font-size:0.75em;margin-bottom:3px;background:var(--bg);border:1px solid var(--border);border-radius:4px;color:var(--text);">
          <div style="display:flex;gap:3px;margin-bottom:4px;">
            <select id="dc-atk-skill-filter-cat" style="flex:1;padding:2px;font-size:0.7em;background:var(--bg);border:1px solid var(--border);border-radius:4px;color:var(--text);">
              <option value="">全部类型</option>
              <option value="physical">物理</option>
              <option value="magical">魔法</option>
              <option value="defense">防御</option>
              <option value="status">状态</option>
            </select>
            <select id="dc-atk-skill-filter-el" style="flex:1;padding:2px;font-size:0.7em;background:var(--bg);border:1px solid var(--border);border-radius:4px;color:var(--text);">
              <option value="">全部属性</option>
              ${ELEMENTS.map(e => `<option value="${e.id}">${e.name}</option>`).join('')}
            </select>
          </div>
        </div>
        <label>选择技能<select id="dc-skill">${getDCSkillOptions('atk')}</select></label>
        <label>连击数<input type="number" id="dc-combo" value="1" min="1" max="10" style="width:70px;"></label>
        <div class="dc-skill-info" id="dc-atk-skill-info">
          <div class="stat-mini">选择技能后显示详情</div>
        </div>
      </div>

      <!-- 计算步骤 -->
      <div class="dc-column">
        <h4>📐 计算步骤</h4>
        <div class="dc-steps-box" id="dc-steps">
          <div style="color:var(--text-muted);text-align:center;padding:20px;">
            点击「计算伤害」后显示完整步骤
          </div>
        </div>
      </div>

      <!-- 防御方技能 -->
      <div class="dc-column">
        <h4>防御方技能（参考）</h4>
        <div class="dc-skill-filter">
          <input type="text" id="dc-def-skill-filter-name" placeholder="搜索技能..." style="width:100%;padding:3px 6px;font-size:0.75em;margin-bottom:3px;background:var(--bg);border:1px solid var(--border);border-radius:4px;color:var(--text);">
          <div style="display:flex;gap:3px;margin-bottom:4px;">
            <select id="dc-def-skill-filter-cat" style="flex:1;padding:2px;font-size:0.7em;background:var(--bg);border:1px solid var(--border);border-radius:4px;color:var(--text);">
              <option value="">全部类型</option>
              <option value="physical">物理</option>
              <option value="magical">魔法</option>
              <option value="defense">防御</option>
              <option value="status">状态</option>
            </select>
            <select id="dc-def-skill-filter-el" style="flex:1;padding:2px;font-size:0.7em;background:var(--bg);border:1px solid var(--border);border-radius:4px;color:var(--text);">
              <option value="">全部属性</option>
              ${ELEMENTS.map(e => `<option value="${e.id}">${e.name}</option>`).join('')}
            </select>
          </div>
        </div>
        <label>选择技能<select id="dc-def-skill">${getDCSkillOptions('def')}</select></label>
        <div class="dc-skill-info" id="dc-def-skill-info">
          <div class="stat-mini">选择技能后显示详情（用于应对判断）</div>
        </div>
      </div>
    </div>
  </div>`;

  // 实时计算事件绑定
  bindDCRealtimeEvents();

  // 如果已有宠物，自动更新能力值
  autoUpdateDC();
}

/** 伤害计算器技能筛选条件变更 */
function onDCSkillFilterChange(side: 'atk' | 'def'): void {
  const nameInput = getEl<HTMLInputElement>(`dc-${side}-skill-filter-name`);
  const catSelect = getEl<HTMLSelectElement>(`dc-${side}-skill-filter-cat`);
  const elSelect = getEl<HTMLSelectElement>(`dc-${side}-skill-filter-el`);

  _dcSkillFilterName[side] = nameInput?.value || '';
  _dcSkillFilterCategory[side] = catSelect?.value || '';
  _dcSkillFilterElement[side] = elSelect?.value || '';

  updateDCSkillSelect(side);
  updateSkillInfo(side);
  autoUpdateDC();
}

/** 绑定伤害计算器的实时事件 */
function bindDCRealtimeEvents(): void {
  const atkNature = getEl<HTMLSelectElement>('dc-atk-nature');
  const defNature = getEl<HTMLSelectElement>('dc-def-nature');
  const atkLevel = getEl<HTMLInputElement>('dc-atk-level');
  const defLevel = getEl<HTMLInputElement>('dc-def-level');
  const skillSelect = getEl<HTMLSelectElement>('dc-skill');
  const defSkillSelect = getEl<HTMLSelectElement>('dc-def-skill');

  const handler = () => autoUpdateDC();

  atkNature?.addEventListener('change', handler);
  defNature?.addEventListener('change', handler);
  atkLevel?.addEventListener('input', handler);
  defLevel?.addEventListener('input', handler);
  skillSelect?.addEventListener('change', () => { updateSkillInfo('atk'); autoUpdateDC(); });
  defSkillSelect?.addEventListener('change', () => updateSkillInfo('def'));

  // 天分区域
  ['atk', 'def'].forEach(side => {
    const area = document.getElementById(`dc-${side}-talent-area`);
    if (area) {
      area.addEventListener('input', handler);
      area.addEventListener('change', handler);
    }
  });

  // 技能筛选事件
  for (const side of ['atk', 'def'] as const) {
    const nameFilter = getEl<HTMLInputElement>(`dc-${side}-skill-filter-name`);
    const catFilter = getEl<HTMLSelectElement>(`dc-${side}-skill-filter-cat`);
    const elFilter = getEl<HTMLSelectElement>(`dc-${side}-skill-filter-el`);
    nameFilter?.addEventListener('input', () => onDCSkillFilterChange(side));
    catFilter?.addEventListener('change', () => onDCSkillFilterChange(side));
    elFilter?.addEventListener('change', () => onDCSkillFilterChange(side));
  }

  // 初始更新技能信息
  updateSkillInfo('atk');
  updateSkillInfo('def');
}

/** 自动更新双方能力值（实时） */
function autoUpdateDC(): void {
  updateSideStats('atk');
  updateSideStats('def');
  updateSideImage('atk');
  updateSideImage('def');
}

/** 更新单侧宠物图片 */
function updateSideImage(side: 'atk' | 'def'): void {
  const imgDiv = document.getElementById(`dc-${side}-img`);
  if (!imgDiv) return;
  const petId = getEl<HTMLInputElement>(`dc-${side}-pet`)?.value;
  const pet = pets.find(p => p.id === petId);
  if (pet?.image_url) {
    imgDiv.innerHTML = `<img src="${petImageSrc(pet.image_url)}" class="dc-pet-thumb" onerror="this.style.display='none'">`;
    imgDiv.style.display = '';
  } else {
    imgDiv.innerHTML = '';
    imgDiv.style.display = 'none';
  }
}

/** 更新单侧能力值面板 */
function updateSideStats(side: 'atk' | 'def'): void {
  const boxId = side === 'atk' ? 'dc-atk-stats' : 'dc-def-stats';
  const box = document.getElementById(boxId);
  if (!box) return;

  const petId = getEl<HTMLInputElement>(`dc-${side}-pet`)?.value;
  const pet = pets.find(p => p.id === petId);
  if (!pet) {
    box.innerHTML = '<div class="stat-mini">搜索并选择宠物后显示能力值</div>';
    return;
  }

  const natureName = getEl<HTMLSelectElement>(`dc-${side}-nature`)?.value || '';
  const nature = getAllNatures()[natureName];
  if (!nature) {
    box.innerHTML = '<div class="stat-mini">请选择性格</div>';
    return;
  }

  const level = +(getEl<HTMLInputElement>(`dc-${side}-level`)?.value || 60);
  const talent = collectDCTalent(side);
  const stats = calcAllStats(pet.base_stats, nature, level, talent);

  const talentStr = Object.entries(talent).map(([k, v]) => STAT_LABELS[k as StatKey] + ':' + v).join(', ') || '无';

  box.innerHTML = `
    <div class="stat-mini-header">${pet.name} Lv.${level} ${natureName}</div>
    <div class="stat-mini">天分: ${talentStr}</div>
    <div class="stat-grid">
      <div>HP</div><div class="stat-num">${stats.hp}</div>
      <div>攻击</div><div class="stat-num">${stats.attack}</div>
      <div>防御</div><div class="stat-num">${stats.defense}</div>
      <div>魔攻</div><div class="stat-num">${stats.magic_attack}</div>
      <div>魔防</div><div class="stat-num">${stats.magic_defense}</div>
      <div>速度</div><div class="stat-num">${stats.speed}</div>
    </div>
    ${renderDCTeamInfo(side)}`;
}

/** 更新技能信息显示 */
function updateSkillInfo(side: 'atk' | 'def'): void {
  const infoId = side === 'atk' ? 'dc-atk-skill-info' : 'dc-def-skill-info';
  const selectId = side === 'atk' ? 'dc-skill' : 'dc-def-skill';
  const infoBox = document.getElementById(infoId);
  if (!infoBox) return;

  const skillId = getEl<HTMLSelectElement>(selectId)?.value;
  const skill = skills.find(s => s.id === skillId);
  if (!skill) {
    infoBox.innerHTML = '<div class="stat-mini">选择技能后显示详情</div>';
    return;
  }

  const catLabel = skill.category === 'physical' ? '物理' : skill.category === 'magical' ? '魔法' : skill.category === 'defense' ? '防御' : '状态';
  const elName = ELEMENTS.find(e => e.id === skill.type)?.name || skill.type;
  const tagDisplay = skill.tags.map(t => `<span class="tag">${SKILL_TAG_LABELS[t] || t}</span>`).join('');
  const prioStr = skill.priority !== 0 ? (skill.priority > 0 ? `先手+${skill.priority}` : `先手${skill.priority}`) : '';

  infoBox.innerHTML = `
    <div class="skill-detail">
      <div><strong>${skill.name}</strong> <span class="skill-type-badge type-${skill.type}">${elName}</span> <span class="skill-cat-badge cat-${skill.category}">${catLabel}</span></div>
      <div>基础威力: ${skill.base_power || 0} | 能耗: ${skill.cost} ${prioStr ? '| ' + prioStr : ''}</div>
      <div class="skill-tags">${tagDisplay || '<span style="color:var(--text-muted);font-size:0.8em;">无标签</span>'}</div>
      ${skill.description ? `<div class="skill-desc">${skill.description}</div>` : ''}
    </div>`;
}

function addDCTalentRow(side: 'atk' | 'def'): void {
  const areaId = side === 'atk' ? 'dc-atk-talent-area' : 'dc-def-talent-area';
  const area = getEl(areaId);
  if (area.children.length >= 3) { showAlert('最多3项天分'); return; }
  const defaultStats = ['hp', 'attack', 'defense'];
  const defaultStat = defaultStats[area.children.length] || 'hp';
  const statOptions = Object.entries(STAT_LABELS).map(([k, v]) => `<option value="${k}"${k === defaultStat ? ' selected' : ''}>${v}</option>`).join('');
  const cls = side === 'atk' ? 'dc-atk' : 'dc-def';
  const div = document.createElement('div');
  div.className = 'talent-row';
  div.innerHTML = `<select class="${cls}-tal-stat">${statOptions}</select><input type="number" class="${cls}-tal-val" value="10" min="0" max="10"><button class="btn-sm btn-danger" onclick="this.parentElement.remove();autoUpdateDC()">×</button>`;
  area.appendChild(div);
  // 给新行加监听
  const newSelect = div.querySelector(`.${cls}-tal-stat`) as HTMLSelectElement;
  const newInput = div.querySelector(`.${cls}-tal-val`) as HTMLInputElement;
  if (newSelect) newSelect.addEventListener('change', autoUpdateDC);
  if (newInput) newInput.addEventListener('input', autoUpdateDC);
}

function collectDCTalent(side: 'atk' | 'def'): TalentConfig {
  const areaId = side === 'atk' ? 'dc-atk-talent-area' : 'dc-def-talent-area';
  const cls = side === 'atk' ? 'dc-atk' : 'dc-def';
  const talent: TalentConfig = {};
  document.querySelectorAll(`#${areaId} .talent-row`).forEach(row => {
    const stat = (row.querySelector(`.${cls}-tal-stat`) as HTMLSelectElement)?.value as StatKey;
    const val = parseInt((row.querySelector(`.${cls}-tal-val`) as HTMLInputElement)?.value || '0');
    if (stat) talent[stat] = val;
  });
  return talent;
}

function calcDamageUI(): void {
  const atkPetId = getEl<HTMLInputElement>('dc-atk-pet').value;
  const defPetId = getEl<HTMLInputElement>('dc-def-pet').value;
  const atkPet = pets.find(p => p.id === atkPetId);
  const defPet = pets.find(p => p.id === defPetId);
  const skill = skills.find(s => s.id === getEl<HTMLSelectElement>('dc-skill').value);
  if (!atkPet || !defPet || !skill) { showAlert('请完整选择攻击方宠物、防御方宠物和技能'); return; }
  if (skill.category === 'status' || skill.category === 'defense') { showAlert('状态/防御技能不造成直接伤害'); return; }

  // 保存双方配置
  saveSideConfig('atk');
  saveSideConfig('def');

  const atkNatureName = getEl<HTMLSelectElement>('dc-atk-nature').value;
  const defNatureName = getEl<HTMLSelectElement>('dc-def-nature').value;
  const atkNature = getAllNatures()[atkNatureName];
  const defNature = getAllNatures()[defNatureName];

  const atkLevel = +getEl<HTMLInputElement>('dc-atk-level').value;
  const defLevel = +getEl<HTMLInputElement>('dc-def-level').value;
  const atkTalent = collectDCTalent('atk');
  const defTalent = collectDCTalent('def');

  const counterMult = +getEl<HTMLInputElement>('dc-counter-mult').value;
  const fixedBoost = +getEl<HTMLInputElement>('dc-fixed').value;
  const powerMult = +getEl<HTMLInputElement>('dc-mult').value;

  const atkStats = calcAllStats(atkPet.base_stats, atkNature, atkLevel, atkTalent);
  const defStats = calcAllStats(defPet.base_stats, defNature, defLevel, defTalent);

  const atkBoost = +getEl<HTMLInputElement>('dc-atk-boost').value / 100;
  const atkDebuff = +getEl<HTMLInputElement>('dc-atk-debuff').value / 100;
  const defBoost = +getEl<HTMLInputElement>('dc-def-boost').value / 100;
  const defDebuff = +getEl<HTMLInputElement>('dc-def-debuff').value / 100;
  const powerLevel = calcPowerLevel(atkBoost, atkDebuff, defBoost, defDebuff);

  const defElements = Array.isArray(defPet.elements) ? defPet.elements : [defPet.elements];
  const atkElements = Array.isArray(atkPet.elements) ? atkPet.elements : [atkPet.elements];

  const effectiveBase = skill.base_power * counterMult;
  const stab = getSTAB(atkElements, skill.type);
  const typeMod = getTypeMultiplier(skill.type, defElements);
  const displayPower = calcDisplayPower(skill, counterMult, atkElements, defElements, fixedBoost, powerMult, powerLevel);

  const isPhysical = skill.category === 'physical';
  const atkStat = isPhysical ? atkStats.attack : atkStats.magic_attack;
  const defStat = isPhysical ? defStats.defense : defStats.magic_defense;
  const atkStatName = isPhysical ? '物攻' : '魔攻';
  const defStatName = isPhysical ? '防御' : '魔防';

  const comboCount = +(getEl<HTMLInputElement>('dc-combo')?.value || 1);
  const singleDamage = calcActualDamage(atkStat, defStat, displayPower);
  const damage = singleDamage * comboCount;
  const damagePct = Math.round(damage / defStats.hp * 100);
  const koCount = Math.ceil(defStats.hp / damage);

  const elName = ELEMENTS.find(e => e.id === skill.type)?.name || skill.type;
  const comboNote = comboCount > 1 ? ` ×${comboCount}连击` : '';

  // 防御方剩余HP
  const defMaxHp = defStats.hp;
  const remainingHp = Math.max(0, defMaxHp - damage);
  const remainingPct = Math.round(remainingHp / defMaxHp * 100);

  // 更新伤害结果面板
  getEl('dc-result-display').innerHTML = `
    <div class="damage-result-final">
      <div class="damage-number">${damage}</div>
      <div class="damage-label">实际伤害${comboNote}</div>
      <div class="damage-meta">
        <div>占防御方HP <strong>${damagePct}%</strong></div>
        <div>约 <strong>${koCount}</strong> 次击倒</div>
      </div>
      <div class="damage-meta">
        <div>单次伤害 <strong>${singleDamage}</strong> | 显示威力 <strong>${displayPower}</strong></div>
        <div>${atkStatName}:${atkStat} / ${defStatName}:${defStat}</div>
      </div>
      <div class="damage-remaining">
        <div>防御方剩余生命</div>
        <div class="remaining-hp">${remainingHp} <small>/ ${defMaxHp}</small></div>
        <div class="remaining-pct">(${remainingPct}%)</div>
      </div>
    </div>`;

  // 更新计算步骤面板
  const catStr = isPhysical ? '物理' : '魔法';
  const stabNote = stab > 1 ? ' (本系加成)' : '';
  const typeNote = typeMod >= 2 ? ' ⚠克制!' : typeMod <= 0.5 ? ' 🛡抵抗' : typeMod === 0.25 ? ' 🛡🛡双重抵抗' : '';

  getEl('dc-steps').innerHTML = `
    <div class="calc-steps">
      <div class="step-section">
        <div class="step-title">一、显示威力计算</div>
        <div class="step-line">① 基础威力: <b>${skill.base_power}</b> × 倍数 <b>${counterMult}</b> = <b>${effectiveBase}</b></div>
        <div class="step-line">② + 固定威力加成 <b>${fixedBoost}</b> = <b>${effectiveBase + fixedBoost}</b></div>
        <div class="step-line">③ × 威力乘区 <b>${powerMult}</b> = <b>${((effectiveBase + fixedBoost) * powerMult).toFixed(1)}</b></div>
        <div class="step-line">④ × 本系加成 <b>×${stab}${stabNote}</b> = <b>${((effectiveBase + fixedBoost) * powerMult * stab).toFixed(1)}</b></div>
        <div class="step-line">⑤ × 克制系数 <b>×${typeMod}${typeNote}</b> = <b>${((effectiveBase + fixedBoost) * powerMult * stab * typeMod).toFixed(1)}</b></div>
        <div class="step-line">⑥ × 能力等级 <b>×${powerLevel.toFixed(2)}</b> = <b>${displayPower}</b> ← 显示威力</div>
      </div>
      <div class="step-section">
        <div class="step-title">二、实际伤害计算</div>
        <div class="step-line">攻击方 ${catStr}: <b>${atkStat}</b> (${atkPet.name})</div>
        <div class="step-line">防御方 ${defStatName}: <b>${defStat}</b> (${defPet.name})</div>
        <div class="step-formula">单次伤害 = ${atkStat} × ${displayPower} × 0.9024 / ${defStat}</div>
        <div class="step-formula">= ${(atkStat * displayPower).toFixed(0)} × 0.9024 / ${defStat}</div>
        <div class="step-formula">= ${(atkStat * displayPower * 0.9024 / defStat).toFixed(1)} ≈ <b>${singleDamage}</b></div>
        ${comboCount > 1 ? `<div class="step-formula" style="margin-top:4px;">连击 ×${comboCount}: <b>${singleDamage}</b> × ${comboCount} = <b style="font-size:1.2em;color:var(--danger)">${damage}</b></div>` : ''}
        <div class="step-line" style="margin-top:8px;">防御方HP <b>${defMaxHp}</b> | 伤害占比 <b>${damagePct}%</b> | 约 <b>${koCount}</b> 次击倒</div>
        <div class="step-line">剩余HP: <b>${defMaxHp}</b> - <b>${damage}</b> = <b style="color:var(--success)">${remainingHp}</b> (${remainingPct}%)</div>
      </div>
    </div>`;
}

// ===== 队伍管理 =====

function getPetById(id: string): Pet | undefined { return pets.find(p => p.id === id); }
function getSkillById(id: string): Skill | undefined { return skills.find(s => s.id === id); }

/** 渲染队伍列表 */
function renderTeamList(): void {
  const container = getEl('teams-content');
  if (!container) return;

  const filled = teams.filter(t => t.pets.some(s => s !== null)).length;
  let html = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
    <span class="filter-count">共 ${filled} / ${teams.length} 支队伍已配置</span>
  </div>`;

  html += '<div class="team-grid">';
  for (let i = 0; i < teams.length; i++) {
    const t = teams[i];
    const petCount = t.pets.filter(s => s !== null).length;
    const petNames = t.pets.filter(s => s !== null).map(s => {
      const p = getPetById(s!.pet_id);
      return p ? p.name : '?';
    });

    html += `<div class="team-card">
      <button class="btn-reset" onclick="resetTeam(${i})" title="重置此队伍">↺ 重置</button>
      <div class="team-card-header">
        <span class="team-card-name" id="team-name-display-${i}" onclick="startEditTeamName(${i})" title="点击修改队伍名">${t.name}</span>
        <div class="team-name-edit" id="team-name-edit-${i}" style="display:none">
          <input type="text" id="team-name-input-${i}" value="${t.name.replace(/"/g, '&quot;')}" maxlength="20" style="width:120px;padding:2px 6px;font-size:1em;background:var(--bg);border:1px solid var(--accent2);border-radius:4px;color:var(--text-primary)">
          <button class="btn-name-ok" onclick="saveTeamName(${i})" title="保存">✓</button>
          <button class="btn-name-cancel" onclick="cancelEditTeamName(${i})" title="取消">✗</button>
        </div>
        <span class="team-card-count">${petCount} / 6</span>
      </div>
      <div class="team-card-pets">
        ${petCount === 0
          ? '<span class="team-card-pet empty">空队伍</span>'
          : petNames.map(n => `<span class="team-card-pet">${n}</span>`).join('')}
      </div>
      <div class="team-card-actions">
        <button class="btn btn-sm" onclick="editTeam(${i})">编辑队伍</button>
      </div>
    </div>`;
  }
  html += '</div>';
  container.innerHTML = html;
}

/** 重置单个队伍 */
function resetTeam(index: number): void {
  showConfirm(`确定要重置「${teams[index].name}」吗？此操作不可撤销。`, () => {
    teams[index] = { id: uid('team'), name: `队伍 ${index + 1}`, pets: Array(6).fill(null), is_battle_ready: false };
    saveTeams();
    renderTeamList();
  });
}

/** 开始编辑队伍名称 */
function startEditTeamName(index: number): void {
  const display = getEl(`team-name-display-${index}`);
  const edit = getEl(`team-name-edit-${index}`);
  const input = getEl<HTMLInputElement>(`team-name-input-${index}`);
  if (display && edit && input) {
    display.style.display = 'none';
    edit.style.display = 'flex';
    input.focus();
    input.select();
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') saveTeamName(index);
      if (e.key === 'Escape') cancelEditTeamName(index);
    });
  }
}

/** 保存队伍名称 */
function saveTeamName(index: number): void {
  const input = getEl<HTMLInputElement>(`team-name-input-${index}`);
  if (!input) return;
  const newName = input.value.trim();
  if (!newName) return; // 不允许空名称
  teams[index].name = newName;
  saveTeams();
  renderTeamList();
}

/** 取消编辑队伍名称 */
function cancelEditTeamName(index: number): void {
  renderTeamList();
}

/** 进入队伍编辑 */
function editTeam(index: number): void {
  teCurrentIndex = index;
  teWorkingTeam = JSON.parse(JSON.stringify(teams[index])); // 深拷贝
  teSelectedSlot = null;
  teSelectedPetId = null;
  teTempConfig = null;
  teFilterName = '';
  teFilterElement = '';
  teSortKey = 'total';
  teSortDesc = true;
  renderTeamEditor();
}

/** 渲染队伍编辑器 */
function renderTeamEditor(): void {
  const container = getEl('teams-content');
  if (!container || !teWorkingTeam) return;

  const idx = teCurrentIndex;
  let html = `
  <div class="te-nav-bar">
    <button class="btn btn-sm btn-secondary" onclick="teNavUp()" title="上一个队伍">↑</button>
    <span class="te-nav-title">队伍 ${idx + 1}: ${teWorkingTeam.name}</span>
    <button class="btn btn-sm btn-secondary" onclick="teNavDown()" title="下一个队伍">↓</button>
    <span style="flex:1"></span>
    <button class="btn btn-sm" onclick="saveCurrentTeam()">💾 保存</button>
    <button class="btn btn-sm btn-secondary" onclick="backToTeamList()">← 返回列表</button>
  </div>
  <div class="te-main">
    <div class="te-left">
      ${renderTeamSlotsHTML()}
      ${renderTeamSearchHTML()}
    </div>
    <div class="te-right" id="te-config-panel">
      ${renderTeamConfigHTML()}
    </div>
  </div>`;

  container.innerHTML = html;

  // 绑定宠物搜索事件
  const teNameInput = getEl<HTMLInputElement>('te-filter-name');
  const teElSelect = getEl<HTMLSelectElement>('te-filter-element');
  const teSortSelect = getEl<HTMLSelectElement>('te-filter-sort');
  const teOrderBtn = getEl('te-filter-order');

  teNameInput?.addEventListener('input', () => { teFilterName = teNameInput.value; renderTeamSearch(); });
  teElSelect?.addEventListener('change', () => { teFilterElement = teElSelect.value; renderTeamSearch(); });
  teSortSelect?.addEventListener('change', () => { teSortKey = teSortSelect.value; renderTeamSearch(); });
  teOrderBtn?.addEventListener('click', () => { teSortDesc = !teSortDesc; renderTeamSearch(); });
}

/** 渲染6个宠物槽位 */
function renderTeamSlotsHTML(): string {
  if (!teWorkingTeam) return '';
  let html = '<div class="te-slots" id="te-slots">';
  for (let i = 0; i < 6; i++) {
    const slot = teWorkingTeam.pets[i];
    const isSelected = teSelectedSlot === i;
    if (slot) {
      const pet = getPetById(slot.pet_id);
      const elNames = pet ? pet.elements.map(e => ELEMENTS.find(el => el.id === e)?.name || e).join('/') : '?';
      html += `<div class="te-slot filled${isSelected ? ' selected' : ''}" onclick="teSelectSlot(${i})">
        <span class="slot-num">#${i + 1}</span>
        <button class="btn-slot-delete" onclick="event.stopPropagation();teDeleteSlot(${i})" title="删除">×</button>
        <span class="slot-pet-name">${pet ? pet.name : '?'}</span>
        <span class="slot-pet-elements">${elNames}</span>
      </div>`;
    } else {
      html += `<div class="te-slot${isSelected ? ' selected' : ''}" onclick="teSelectSlot(${i})">
        <span class="slot-num">#${i + 1}</span>
        <span class="slot-empty-text">空位置</span>
      </div>`;
    }
  }
  html += '</div>';
  return html;
}

/** 渲染宠物搜索区 */
function renderTeamSearchHTML(): string {
  // 元素筛选下拉
  const elOpts = ELEMENTS.map(e => {
    const sel = teFilterElement === e.id ? ' selected' : '';
    return `<option value="${e.id}"${sel}>${e.name}</option>`;
  }).join('');

  const orderLabel = teSortDesc ? '↓ 降序' : '↑ 升序';

  return `<div class="te-pet-search">
    <div class="filter-bar" style="margin-bottom:10px">
      <input type="text" id="te-filter-name" placeholder="搜索宠物名称..." class="filter-input" value="${teFilterName}">
      <select id="te-filter-element" class="filter-select">
        <option value="">全部系别</option>
        ${elOpts}
      </select>
      <select id="te-filter-sort" class="filter-select">
        <option value="total"${teSortKey === 'total' ? ' selected' : ''}>种族值和</option>
        <option value="hp"${teSortKey === 'hp' ? ' selected' : ''}>HP</option>
        <option value="attack"${teSortKey === 'attack' ? ' selected' : ''}>攻击</option>
        <option value="defense"${teSortKey === 'defense' ? ' selected' : ''}>防御</option>
        <option value="magic_attack"${teSortKey === 'magic_attack' ? ' selected' : ''}>魔攻</option>
        <option value="magic_defense"${teSortKey === 'magic_defense' ? ' selected' : ''}>魔防</option>
        <option value="speed"${teSortKey === 'speed' ? ' selected' : ''}>速度</option>
      </select>
      <button id="te-filter-order" class="btn-sm btn-secondary">${orderLabel}</button>
    </div>
    <div id="te-search-results" class="te-search-results">
      ${renderTeamSearchResults()}
    </div>
  </div>`;
}

/** 获取队伍搜索中过滤+排序后的宠物 */
function getTeamFilteredPets(): Pet[] {
  let result = [...pets];

  if (teFilterName.trim()) {
    const q = teFilterName.trim().toLowerCase();
    result = result.filter(p => p.name.toLowerCase().includes(q) || p.name_en.toLowerCase().includes(q));
  }
  if (teFilterElement) {
    result = result.filter(p => p.elements[0] === teFilterElement || p.elements[1] === teFilterElement);
  }

  result.sort((a, b) => {
    let va: number, vb: number;
    if (teSortKey === 'total') {
      va = a.base_stats.total || (a.base_stats.hp + a.base_stats.attack + a.base_stats.defense + a.base_stats.magic_attack + a.base_stats.magic_defense + a.base_stats.speed);
      vb = b.base_stats.total || (b.base_stats.hp + b.base_stats.attack + b.base_stats.defense + b.base_stats.magic_attack + b.base_stats.magic_defense + b.base_stats.speed);
    } else {
      va = (a.base_stats as any)[teSortKey] || 0;
      vb = (b.base_stats as any)[teSortKey] || 0;
    }
    return teSortDesc ? vb - va : va - vb;
  });

  return result;
}

/** 获取队伍编辑器中筛选后的技能 */
function getTeamFilteredSkills(): Skill[] {
  let result = [...skills];
  if (teSkillFilterName.trim()) {
    const kw = teSkillFilterName.trim().toLowerCase();
    result = result.filter(s => s.name.toLowerCase().includes(kw));
  }
  if (teSkillFilterCategory) {
    result = result.filter(s => s.category === teSkillFilterCategory);
  }
  if (teSkillFilterElement) {
    result = result.filter(s => s.type === teSkillFilterElement);
  }
  return result;
}

function renderTeamSearchResults(): string {
  const filtered = getTeamFilteredPets();
  if (filtered.length === 0) return '<div class="empty" style="padding:20px">没有匹配的宠物</div>';

  return filtered.map(p => {
    const total = p.base_stats.total || (p.base_stats.hp + p.base_stats.attack + p.base_stats.defense + p.base_stats.magic_attack + p.base_stats.magic_defense + p.base_stats.speed);
    const elNames = p.elements.map(e => ELEMENTS.find(el => el.id === e)?.name || e).join('/');
    const inTeam = teWorkingTeam ? teWorkingTeam.pets.some(s => s && s.pet_id === p.id) : false;
    const isSelected = teSelectedPetId === p.id;
    return `<div class="te-search-item${inTeam ? ' in-team' : ''}${isSelected ? ' selected' : ''}" onclick="teSelectSearchPet('${p.id}')" title="${inTeam ? '该宠物已在队伍中' : ''}">
      <div class="tsi-name">${p.name}</div>
      <div class="tsi-elements">${elNames}</div>
      <div class="tsi-total">总和 ${total}</div>
    </div>`;
  }).join('');
}

function renderTeamSearch(): void {
  const container = getEl('te-search-results');
  if (container) container.innerHTML = renderTeamSearchResults();
}

/** 仅更新4个技能下拉框的选项（避免整面板重渲染导致输入框失焦） */
function updateTeamSkillSelects(): void {
  const filtered = getTeamFilteredSkills();
  for (let i = 0; i < 4; i++) {
    const sel = getEl<HTMLSelectElement>(`te-skill-${i}`);
    if (!sel) continue;
    const currentVal = sel.value;
    sel.innerHTML = (filtered.length === 0 ? '<option value="">-- 无匹配技能 --</option>' : '<option value="">-- 选择技能 --</option>') +
      filtered.map(s => `<option value="${s.id}">${s.name} [${ELEMENTS.find(e => e.id === s.type)?.name || s.type}] ${s.base_power}威</option>`).join('');
    if (currentVal && sel.querySelector(`option[value="${currentVal}"]`)) {
      sel.value = currentVal;
    }
  }
}

/** 技能筛选条件变更（队伍编辑器） */
function onTeamSkillFilterChange(): void {
  const nameInput = getEl<HTMLInputElement>('te-skill-filter-name');
  const catSelect = getEl<HTMLSelectElement>('te-skill-filter-cat');
  const elSelect = getEl<HTMLSelectElement>('te-skill-filter-el');

  if (nameInput) teSkillFilterName = nameInput.value;
  if (catSelect) teSkillFilterCategory = catSelect.value;
  if (elSelect) teSkillFilterElement = elSelect.value;

  updateTeamSkillSelects();
}

/** 渲染右侧配置面板 */
function renderTeamConfigHTML(): string {
  if (teSelectedSlot === null && teSelectedPetId === null) {
    return '<div class="te-config-empty">← 请从左侧选择一个宠物</div>';
  }

  let pet: Pet | undefined;
  let config: PetConfig | null = null;
  let isAdding = false; // 是否从搜索列表添加

  if (teSelectedSlot !== null && teWorkingTeam) {
    // 编辑已有槽位
    const slot = teWorkingTeam.pets[teSelectedSlot];
    if (slot) {
      pet = getPetById(slot.pet_id);
      config = teTempConfig || JSON.parse(JSON.stringify(slot));
    }
  } else if (teSelectedPetId !== null) {
    // 从搜索列表查看
    pet = getPetById(teSelectedPetId);
    if (pet && teWorkingTeam) {
      const inTeam = teWorkingTeam.pets.some(s => s && s.pet_id === pet!.id);
      if (!inTeam) {
        isAdding = true;
        config = teTempConfig || {
          pet_id: pet.id,
          nature: '固执',
          talent: {} as TalentConfig,
          level: 60,
          bloodline: null,
          skills: ['', '', '', ''] as [string, string, string, string],
          fifth_skill: null,
          willpower_element: pet.willpower_element,
        };
      } else {
        // 已在队伍中，显示默认配置（只读）
        config = {
          pet_id: pet.id,
          nature: '固执',
          talent: {} as TalentConfig,
          level: 60,
          bloodline: null,
          skills: ['', '', '', ''] as [string, string, string, string],
          fifth_skill: null,
          willpower_element: pet.willpower_element,
        };
      }
    }
  }

  if (!pet || !config) return '<div class="te-config-empty">← 请从左侧选择一个宠物</div>';

  const total = pet.base_stats.total || (pet.base_stats.hp + pet.base_stats.attack + pet.base_stats.defense + pet.base_stats.magic_attack + pet.base_stats.magic_defense + pet.base_stats.speed);
  const elNames = pet.elements.map(e => ELEMENTS.find(el => el.id === e)?.name || e).join(' / ');
  const imgSrc = petImageSrc(pet.image_url);
  const inTeam = !isAdding && teSelectedSlot === null && teWorkingTeam ? teWorkingTeam.pets.some(s => s && s.pet_id === pet.id) : false;
  const readOnly = inTeam; // 从搜索列表点击已在队伍中的宠物 → 只读

  let html = '<div class="te-config">';

  // 宠物信息展示
  html += `<div class="pet-info-display">
    ${imgSrc ? `<img src="${imgSrc}" onerror="this.style.display='none'" style="width:64px;height:64px;object-fit:contain;border-radius:8px;margin-bottom:4px">` : ''}
    <div class="pid-name">${pet.name} <span style="font-size:0.7em;color:var(--text-muted)">NO.${pet.number}</span></div>
    <div class="pid-elements">${elNames}${pet.willpower_element ? ' | 愿力: ' + (ELEMENTS.find(e => e.id === pet.willpower_element)?.name || pet.willpower_element) : ''}</div>
    <div class="pid-stats">
      <span>HP: ${pet.base_stats.hp}</span><span>攻击: ${pet.base_stats.attack}</span><span>防御: ${pet.base_stats.defense}</span>
      <span>魔攻: ${pet.base_stats.magic_attack}</span><span>魔防: ${pet.base_stats.magic_defense}</span><span>速度: ${pet.base_stats.speed}</span>
    </div>
    <div style="font-size:0.75em;color:var(--accent);margin-top:4px">种族值和: ${total}</div>
  </div>`;

  // 只在非只读模式下显示编辑
  if (!readOnly) {
    // 性格选择
    const natures = getAllNatures();
    const natureOpts = Object.keys(natures).map(n => {
      const na = natures[n];
      return `<option value="${n}"${config.nature === n ? ' selected' : ''}>${n} (${STAT_LABELS[na.boost]}↑ ${STAT_LABELS[na.nerf]}↓)</option>`;
    }).join('');
    html += `<div class="config-section">
      <h4>性格</h4>
      <select id="te-nature" onchange="teOnConfigChange()">${natureOpts}</select>
    </div>`;

    // 天分
    html += `<div class="config-section">
      <h4>天分（最多3项）</h4>
      <div id="te-talent-area">${renderTETalentRows(config.talent)}</div>
      ${Object.keys(config.talent).length < 3 ? '<button class="btn btn-sm btn-secondary mt-2" onclick="teAddTalent()">+ 添加天分</button>' : ''}
    </div>`;

    // 愿力属性
    const wpOpts = ELEMENTS.map(e => `<option value="${e.id}"${config.willpower_element === e.id ? ' selected' : ''}>${e.name}</option>`).join('');
    html += `<div class="config-section">
      <h4>愿力属性</h4>
      <select id="te-willpower" onchange="teOnConfigChange()">
        <option value="">无</option>
        ${wpOpts}
      </select>
    </div>`;

    // 第五技能
    html += `<div class="config-section">
      <h4>第五技能</h4>
      <div class="fifth-skill-row">
        <label><input type="radio" name="te-fifth" value="willpower"${config.fifth_skill === 'willpower' ? ' checked' : ''} onchange="teOnConfigChange()"> 愿力</label>
        <label><input type="radio" name="te-fifth" value="boss"${config.fifth_skill === 'boss' ? ' checked' : ''} onchange="teOnConfigChange()"> 首领化</label>
        <label><input type="radio" name="te-fifth" value=""${!config.fifth_skill ? ' checked' : ''} onchange="teOnConfigChange()"> 无</label>
      </div>
    </div>`;

    // 技能选择（4个槽位）
    const filteredSkills = getTeamFilteredSkills();
    const skillOpts = filteredSkills.map(s => `<option value="${s.id}">${s.name} [${ELEMENTS.find(e => e.id === s.type)?.name || s.type}] ${s.base_power}威</option>`).join('');
    const noSkillOpt = filteredSkills.length === 0 ? '<option value="">-- 无匹配技能 --</option>' : '<option value="">-- 选择技能 --</option>';

    html += `<div class="config-section">
      <h4>携带技能（最多4个）</h4>
      <div class="te-skill-filter">
        <input type="text" id="te-skill-filter-name" placeholder="搜索技能..." value="${teSkillFilterName.replace(/"/g, '&quot;')}"
          style="width:100%;padding:3px 6px;font-size:0.75em;margin-bottom:4px;background:var(--bg);border:1px solid var(--border);border-radius:4px;color:var(--text);">
        <div style="display:flex;gap:4px;margin-bottom:6px;">
          <select id="te-skill-filter-cat" style="flex:1;padding:3px;font-size:0.72em;background:var(--bg);border:1px solid var(--border);border-radius:4px;color:var(--text);">
            <option value="">全部类型</option>
            <option value="physical"${teSkillFilterCategory === 'physical' ? ' selected' : ''}>物理</option>
            <option value="magical"${teSkillFilterCategory === 'magical' ? ' selected' : ''}>魔法</option>
            <option value="defense"${teSkillFilterCategory === 'defense' ? ' selected' : ''}>防御</option>
            <option value="status"${teSkillFilterCategory === 'status' ? ' selected' : ''}>状态</option>
          </select>
          <select id="te-skill-filter-el" style="flex:1;padding:3px;font-size:0.72em;background:var(--bg);border:1px solid var(--border);border-radius:4px;color:var(--text);">
            <option value="">全部属性</option>
            ${ELEMENTS.map(e => `<option value="${e.id}"${teSkillFilterElement === e.id ? ' selected' : ''}>${e.name}</option>`).join('')}
          </select>
        </div>
      </div>`;
    for (let i = 0; i < 4; i++) {
      const slotOpts = filteredSkills.map(s => `<option value="${s.id}"${config.skills[i] === s.id ? ' selected' : ''}>${s.name} [${ELEMENTS.find(e => e.id === s.type)?.name || s.type}] ${s.base_power}威</option>`).join('');
      html += `<div class="skill-slot-row">
        <span style="font-size:0.75em;color:var(--text-muted);width:20px">${i + 1}.</span>
        <select id="te-skill-${i}" onchange="teOnConfigChange()">
          ${noSkillOpt}
          ${slotOpts}
        </select>
      </div>`;
    }
    html += '</div>';

    // 按钮
    if (isAdding) {
      html += `<div class="form-error" id="te-config-error" style="display:none"></div>`;
      html += `<button class="btn btn-add-slot" onclick="teSavePetConfig()">➕ 添加到队伍</button>`;
    } else if (teSelectedSlot !== null) {
      html += `<div class="form-error" id="te-config-error" style="display:none"></div>`;
      html += `<button class="btn btn-add-slot" onclick="teSavePetConfig()">💾 保存宠物配置</button>`;
    }
  } else {
    // 只读模式：提示已在队伍中
    html += '<div style="text-align:center;color:var(--text-muted);padding:20px;font-size:0.85em">该宠物已在队伍中<br>请在左侧槽位中点击查看其配置</div>';
  }

  html += '</div>';
  return html;
}

/** 渲染天分行 */
function renderTETalentRows(talent: TalentConfig): string {
  const entries = Object.entries(talent);
  if (entries.length === 0) return '<div style="font-size:0.75em;color:var(--text-muted)">暂无天分，点击下方按钮添加</div>';
  return entries.map(([stat, val]) => {
    const statOpts = (Object.keys(STAT_LABELS) as StatKey[]).map(s =>
      `<option value="${s}"${s === stat ? ' selected' : ''}>${STAT_LABELS[s]}</option>`
    ).join('');
    return `<div class="talent-row">
      <select onchange="teOnConfigChange()" data-stat="${stat}">${statOpts}</select>
      <input type="number" min="0" max="10" value="${val}" oninput="teOnConfigChange()" data-stat="${stat}" style="width:60px">
      <button class="btn btn-sm btn-danger" onclick="teRemoveTalent('${stat}')">×</button>
    </div>`;
  }).join('');
}

/** 收集当前右侧面板的配置 */
function teCollectConfig(): PetConfig | null {
  if (!teTempConfig) return null;
  const natureEl = getEl<HTMLSelectElement>('te-nature');
  const wpEl = getEl<HTMLSelectElement>('te-willpower');
  const fifthRadios = document.getElementsByName('te-fifth') as NodeListOf<HTMLInputElement>;

  const config: PetConfig = { ...teTempConfig };

  if (natureEl) config.nature = natureEl.value;
  if (wpEl) config.willpower_element = wpEl.value as ElementId | null || null;

  // Collect talent
  const talentArea = getEl('te-talent-area');
  if (talentArea) {
    const newTalent: TalentConfig = {};
    talentArea.querySelectorAll('.talent-row').forEach(row => {
      const sel = row.querySelector('select');
      const inp = row.querySelector('input');
      if (sel && inp) {
        const stat = sel.value as StatKey;
        const val = parseInt(inp.value) || 0;
        newTalent[stat] = Math.max(0, Math.min(10, val));
      }
    });
    config.talent = newTalent;
  }

  // Collect skills
  for (let i = 0; i < 4; i++) {
    const sel = getEl<HTMLSelectElement>(`te-skill-${i}`);
    if (sel) config.skills[i] = sel.value;
  }

  // Collect fifth skill
  for (const r of Array.from(fifthRadios)) {
    if (r.checked) {
      config.fifth_skill = r.value as FifthSkillType | null || null;
      break;
    }
  }

  return config;
}

/** 配置变更时更新teTempConfig */
function teOnConfigChange(): void {
  const updated = teCollectConfig();
  if (updated) teTempConfig = updated;
}

/** 点击槽位 */
function teSelectSlot(slotIdx: number): void {
  if (!teWorkingTeam) return;
  // 先保存当前编辑的配置
  teSaveCurrentEdits();
  const slot = teWorkingTeam.pets[slotIdx];
  if (slot) {
    teSelectedSlot = slotIdx;
    teSelectedPetId = null;
    teTempConfig = JSON.parse(JSON.stringify(slot));
  } else {
    teSelectedSlot = null;
    teSelectedPetId = null;
    teTempConfig = null;
  }
  refreshTeamEditor();
}

/** 删除槽位中的宠物 */
function teDeleteSlot(slotIdx: number): void {
  if (!teWorkingTeam) return;
  const slot = teWorkingTeam.pets[slotIdx];
  if (!slot) return;
  const pet = getPetById(slot.pet_id);
  showConfirm(`确定从队伍中移除「${pet?.name || '?'}」吗？`, () => {
    teSaveCurrentEdits();
    teWorkingTeam!.pets[slotIdx] = null;
    if (teSelectedSlot === slotIdx) {
      teSelectedSlot = null;
      teTempConfig = null;
    }
    refreshTeamEditor();
  });
}

/** 从搜索列表点击宠物 */
function teSelectSearchPet(petId: string): void {
  if (!teWorkingTeam) return;
  teSaveCurrentEdits();
  const inTeam = teWorkingTeam.pets.some(s => s && s.pet_id === petId);
  teSelectedPetId = petId;
  teSelectedSlot = null;

  if (inTeam) {
    teTempConfig = null;
  } else {
    const pet = getPetById(petId);
    if (pet) {
      teTempConfig = {
        pet_id: pet.id,
        nature: '固执',
        talent: {} as TalentConfig,
        level: 60,
        bloodline: null,
        skills: ['', '', '', ''] as [string, string, string, string],
        fifth_skill: null,
        willpower_element: pet.willpower_element,
      };
    }
  }
  refreshTeamEditor();
}

/** 添加天分 */
function teAddTalent(): void {
  if (!teTempConfig) return;
  const current = Object.keys(teTempConfig.talent);
  if (current.length >= 3) return;

  // 默认顺序：HP → 攻击 → 防御
  const defaults: StatKey[] = ['hp', 'attack', 'defense'];
  for (const d of defaults) {
    if (!(d in teTempConfig.talent)) {
      teTempConfig.talent[d] = 10;
      break;
    }
  }
  // 如果3个默认都有，选第一个未使用的
  if (Object.keys(teTempConfig.talent).length === current.length) {
    for (const s of (Object.keys(STAT_LABELS) as StatKey[])) {
      if (!(s in teTempConfig.talent)) {
        teTempConfig.talent[s] = 10;
        break;
      }
    }
  }
  refreshTeamEditor();
}

/** 删除天分 */
function teRemoveTalent(stat: string): void {
  if (!teTempConfig) return;
  delete teTempConfig.talent[stat as StatKey];
  refreshTeamEditor();
}

/** 保存宠物配置：编辑已有槽位则更新，从搜索添加则放入空槽位 */
function teSavePetConfig(): void {
  if (!teWorkingTeam || !teTempConfig) return;

  const config = teCollectConfig();
  if (!config) return;
  if (!config.pet_id) return;

  if (teSelectedSlot !== null) {
    // 编辑已有槽位
    teWorkingTeam.pets[teSelectedSlot] = config;
    teTempConfig = JSON.parse(JSON.stringify(config));
    refreshTeamEditor();
  } else if (teSelectedPetId) {
    // 从搜索列表添加新宠物
    if (teWorkingTeam.pets.some(s => s && s.pet_id === config.pet_id)) {
      showTEConfigError('该宠物已在队伍中');
      return;
    }
    const emptyIdx = teWorkingTeam.pets.findIndex(s => s === null);
    if (emptyIdx < 0) {
      showTEConfigError('队伍已满（6个位置），请先删除一个');
      return;
    }
    teWorkingTeam.pets[emptyIdx] = config;
    teSelectedPetId = null;
    teSelectedSlot = emptyIdx;
    teTempConfig = JSON.parse(JSON.stringify(config));
    refreshTeamEditor();
  }
}

function showTEConfigError(msg: string): void {
  const el = getEl('te-config-error');
  if (el) { el.textContent = msg; el.style.display = 'block'; }
}

/** 保存当前正在编辑的内容到working team */
function teSaveCurrentEdits(): void {
  if (!teWorkingTeam) return;
  if (teSelectedSlot !== null && teTempConfig) {
    const config = teCollectConfig();
    if (config) teWorkingTeam.pets[teSelectedSlot] = config;
  }
}

/** 刷新编辑器（保持编辑状态） */
function refreshTeamEditor(): void {
  if (!teWorkingTeam) return;
  // 更新槽位
  const slotsEl = getEl('te-slots');
  if (slotsEl) slotsEl.outerHTML = renderTeamSlotsHTML();
  // 更新搜索高亮
  renderTeamSearch();
  // 更新右侧面板
  const configEl = getEl('te-config-panel');
  if (configEl) configEl.innerHTML = renderTeamConfigHTML();
  // 绑定技能筛选事件（每次重渲染后重新绑定）
  bindTeamSkillFilterEvents();
}

/** 绑定队伍编辑器技能筛选栏事件 */
function bindTeamSkillFilterEvents(): void {
  const nameInput = getEl<HTMLInputElement>('te-skill-filter-name');
  const catSelect = getEl<HTMLSelectElement>('te-skill-filter-cat');
  const elSelect = getEl<HTMLSelectElement>('te-skill-filter-el');

  // 移除旧事件避免重复：用新元素替换（innerHTML 后元素已是新的）
  nameInput?.addEventListener('input', onTeamSkillFilterChange);
  catSelect?.addEventListener('change', onTeamSkillFilterChange);
  elSelect?.addEventListener('change', onTeamSkillFilterChange);
}

/** 导航：上一个队伍 */
function teNavUp(): void {
  teSaveCurrentEdits();
  // 检查是否有更改
  if (teWorkingTeam && JSON.stringify(teWorkingTeam.pets) !== JSON.stringify(teams[teCurrentIndex].pets)) {
    showConfirm('当前队伍有未保存的修改，确定切换吗？', () => {
      teCurrentIndex = (teCurrentIndex - 1 + MAX_TEAMS) % MAX_TEAMS;
      teWorkingTeam = JSON.parse(JSON.stringify(teams[teCurrentIndex]));
      teSelectedSlot = null;
      teSelectedPetId = null;
      teTempConfig = null;
      renderTeamEditor();
    });
    return;
  }
  teCurrentIndex = (teCurrentIndex - 1 + MAX_TEAMS) % MAX_TEAMS;
  teWorkingTeam = JSON.parse(JSON.stringify(teams[teCurrentIndex]));
  teSelectedSlot = null;
  teSelectedPetId = null;
  teTempConfig = null;
  renderTeamEditor();
}

/** 导航：下一个队伍 */
function teNavDown(): void {
  teSaveCurrentEdits();
  if (teWorkingTeam && JSON.stringify(teWorkingTeam.pets) !== JSON.stringify(teams[teCurrentIndex].pets)) {
    showConfirm('当前队伍有未保存的修改，确定切换吗？', () => {
      teCurrentIndex = (teCurrentIndex + 1) % MAX_TEAMS;
      teWorkingTeam = JSON.parse(JSON.stringify(teams[teCurrentIndex]));
      teSelectedSlot = null;
      teSelectedPetId = null;
      teTempConfig = null;
      renderTeamEditor();
    });
    return;
  }
  teCurrentIndex = (teCurrentIndex + 1) % MAX_TEAMS;
  teWorkingTeam = JSON.parse(JSON.stringify(teams[teCurrentIndex]));
  teSelectedSlot = null;
  teSelectedPetId = null;
  teTempConfig = null;
  renderTeamEditor();
}

/** 保存当前队伍 */
function saveCurrentTeam(): void {
  if (!teWorkingTeam) return;

  teSaveCurrentEdits();

  // 验证至少一个宠物
  if (!teWorkingTeam.pets.some(s => s !== null)) {
    showAlert('请至少配置一个宠物后再保存');
    return;
  }

  teWorkingTeam.is_battle_ready = teWorkingTeam.pets.some(s => s !== null);
  teams[teCurrentIndex] = JSON.parse(JSON.stringify(teWorkingTeam));
  saveTeams();
  showAlert('队伍已保存');
}

/** 返回队伍列表 */
function backToTeamList(): void {
  if (teWorkingTeam) {
    teSaveCurrentEdits();
    const original = JSON.stringify(teams[teCurrentIndex].pets);
    const current = JSON.stringify(teWorkingTeam.pets);
    if (original !== current) {
      showConfirm('有未保存的修改，确定返回吗？', () => {
        teWorkingTeam = null;
        teSelectedSlot = null;
        teSelectedPetId = null;
        teTempConfig = null;
        renderTeamList();
      });
      return;
    }
  }
  teWorkingTeam = null;
  teSelectedSlot = null;
  teSelectedPetId = null;
  teTempConfig = null;
  renderTeamList();
}

// ===== 导入/导出 =====

/** 宠物字段校验（宽松：只验证必须字段） */
function validatePet(obj: any): obj is Pet {
  if (!obj || typeof obj !== 'object') return false;
  if (typeof obj.name !== 'string' || !obj.name.trim()) return false;
  if (typeof obj.number !== 'string') return false;
  if (!Array.isArray(obj.elements) || obj.elements.length < 1 || obj.elements.length > 2) return false;
  for (const e of obj.elements) {
    if (!ELEMENTS.some(el => el.id === e)) return false;
  }
  if (obj.willpower_element !== null && obj.willpower_element !== undefined) {
    if (!ELEMENTS.some(el => el.id === obj.willpower_element)) return false;
  }
  if (!obj.base_stats || typeof obj.base_stats !== 'object') return false;
  for (const k of ['hp', 'attack', 'defense', 'magic_attack', 'magic_defense', 'speed'] as StatKey[]) {
    if (typeof obj.base_stats[k] !== 'number') return false;
  }
  return true;
}

/** 技能字段校验 */
function validateSkill(obj: any): obj is Skill {
  if (!obj || typeof obj !== 'object') return false;
  if (typeof obj.name !== 'string' || !obj.name.trim()) return false;
  if (!ELEMENTS.some(el => el.id === obj.type)) return false;
  if (!['physical', 'magical', 'status', 'defense'].includes(obj.category)) return false;
  if (typeof obj.base_power !== 'number') return false;
  if (typeof obj.cost !== 'number') return false;
  if (typeof obj.priority !== 'number') return false;
  return true;
}

/** 导出宠物 */
async function exportPets(): Promise<void> {
  if (!window.electronAPI?.saveFileDialog) {
    showAlert('导出功能仅在 Electron 环境下可用');
    return;
  }
  if (pets.length === 0) {
    showAlert('没有宠物数据可导出');
    return;
  }
  const packed = DataPack.pack(pets);
  const result = await window.electronAPI.saveFileDialog('宠物图鉴导出.petsim', packed);
  if (!result.success) {
    // 用户取消不算错误
    if (result.error !== '取消保存') showAlert('导出失败: ' + (result.error || '未知错误'));
  }
}

/** 导入宠物 */
async function importPets(): Promise<void> {
  if (!window.electronAPI?.openFileDialog) {
    showAlert('导入功能仅在 Electron 环境下可用');
    return;
  }

  // 第1步：选择文件
  const result = await window.electronAPI.openFileDialog();
  if (!result.success) {
    if (result.error !== '取消选择') showAlert('读取文件失败: ' + (result.error || '未知错误'));
    return;
  }
  if (!result.content) return;

  // 第2步：解析 + 逐条验证
  let imported: unknown;
  try {
    imported = DataPack.unpack(result.content);
  } catch {
    showAlert('导入失败：文件格式不正确，无法解析。现有数据未受影响。');
    return;
  }
  if (!Array.isArray(imported)) {
    showAlert('导入失败：数据格式不正确（应为宠物数组）。现有数据未受影响。');
    return;
  }
  const list = imported as any[];
  if (list.length === 0) {
    showAlert('导入失败：文件中没有宠物数据。现有数据未受影响。');
    return;
  }

  const invalid: string[] = [];
  for (let i = 0; i < list.length; i++) {
    if (!validatePet(list[i])) {
      invalid.push(`第 ${i + 1} 个 (${list[i]?.name || '无名'})`);
    }
  }
  if (invalid.length > 0) {
    showAlert(`导入失败：以下宠物数据不完整，已全部取消。现有数据未受影响。\n${invalid.join('\n')}`);
    return;
  }

  // 第3步：确认清空
  const msg = pets.length > 0
    ? `将导入 ${list.length} 只宠物，清空并替换现有的 ${pets.length} 只。确定继续吗？`
    : `将导入 ${list.length} 只宠物。确定继续吗？`;
  showConfirm(msg, () => {
    // 第4步：清空 + 写入
    pets = list.map(p => ({
      ...p,
      willpower_element: p.willpower_element || null,
    }));
    saveData('pets', pets);
    renderPetList();
    showAlert(`导入成功！已替换为 ${pets.length} 只宠物`);
  });
}

/** 导出技能 */
async function exportSkills(): Promise<void> {
  if (!window.electronAPI?.saveFileDialog) {
    showAlert('导出功能仅在 Electron 环境下可用');
    return;
  }
  if (skills.length === 0) {
    showAlert('没有技能数据可导出');
    return;
  }
  const packed = DataPack.pack(skills);
  const result = await window.electronAPI.saveFileDialog('技能图鉴导出.petsim', packed);
  if (!result.success) {
    if (result.error !== '取消保存') showAlert('导出失败: ' + (result.error || '未知错误'));
  }
}

/** 导入技能 */
async function importSkills(): Promise<void> {
  if (!window.electronAPI?.openFileDialog) {
    showAlert('导入功能仅在 Electron 环境下可用');
    return;
  }

  // 第1步：选择文件
  const result = await window.electronAPI.openFileDialog();
  if (!result.success) {
    if (result.error !== '取消选择') showAlert('读取文件失败: ' + (result.error || '未知错误'));
    return;
  }
  if (!result.content) return;

  // 第2步：解析 + 逐条验证
  let imported: unknown;
  try {
    imported = DataPack.unpack(result.content);
  } catch {
    showAlert('导入失败：文件格式不正确，无法解析。现有数据未受影响。');
    return;
  }
  if (!Array.isArray(imported)) {
    showAlert('导入失败：数据格式不正确（应为技能数组）。现有数据未受影响。');
    return;
  }
  const list = imported as any[];
  if (list.length === 0) {
    showAlert('导入失败：文件中没有技能数据。现有数据未受影响。');
    return;
  }

  const invalid: string[] = [];
  for (let i = 0; i < list.length; i++) {
    if (!validateSkill(list[i])) {
      invalid.push(`第 ${i + 1} 个 (${list[i]?.name || '无名'})`);
    }
  }
  if (invalid.length > 0) {
    showAlert(`导入失败：以下技能数据不完整，已全部取消。现有数据未受影响。\n${invalid.join('\n')}`);
    return;
  }

  // 第3步：确认清空
  const msg = skills.length > 0
    ? `将导入 ${list.length} 个技能，清空并替换现有的 ${skills.length} 个。确定继续吗？`
    : `将导入 ${list.length} 个技能。确定继续吗？`;
  showConfirm(msg, () => {
    // 第4步：清空 + 写入
    skills = list.map(s => ({ ...s, tags: s.tags || [] }));
    saveData('skills', skills);
    renderSkillList();
    showAlert(`导入成功！已替换为 ${skills.length} 个技能`);
  });
}

// ===== 全局注册 =====

(window as any).editPet = editPet;
(window as any).deletePet = deletePet;
(window as any).savePet = savePet;
(window as any).showPetForm = showPetForm;
(window as any).closeModal = closeModal;
(window as any).showConfirm = showConfirm;
(window as any).showAlert = showAlert;
(window as any).showSkillForm = showSkillForm;
(window as any).editSkill = editSkill;
(window as any).deleteSkill = deleteSkill;
(window as any).saveSkill = saveSkill;
(window as any).addTalentRow = addTalentRow;
(window as any).autoCalcAbility = autoCalcAbility;
(window as any).calcDamageUI = calcDamageUI;
(window as any).addDCTalentRow = addDCTalentRow;
(window as any).autoUpdateDC = autoUpdateDC;
(window as any).dcSearchPet = dcSearchPet;
(window as any).dcSelectPet = dcSelectPet;
(window as any).dcClearPet = dcClearPet;
(window as any).dcPetKeydown = dcPetKeydown;
(window as any).dcPetBlur = dcPetBlur;
(window as any).dcSelectTeam = dcSelectTeam;
(window as any).dcSelectTeamPet = dcSelectTeamPet;
(window as any).showNatureManager = showNatureManager;
(window as any).saveCustomNature = saveCustomNature;
(window as any).deleteCustomNature = deleteCustomNature;
(window as any).showImagePicker = showImagePicker;
(window as any).filterImagePicker = filterImagePicker;
(window as any).cancelImagePicker = cancelImagePicker;
(window as any).selectPetImage = selectPetImage;
(window as any).clearPetImage = clearPetImage;
(window as any).editTeam = editTeam;
(window as any).resetTeam = resetTeam;
(window as any).startEditTeamName = startEditTeamName;
(window as any).saveTeamName = saveTeamName;
(window as any).cancelEditTeamName = cancelEditTeamName;
(window as any).teSelectSlot = teSelectSlot;
(window as any).teDeleteSlot = teDeleteSlot;
(window as any).teSelectSearchPet = teSelectSearchPet;
(window as any).teAddTalent = teAddTalent;
(window as any).teRemoveTalent = teRemoveTalent;
(window as any).teOnConfigChange = teOnConfigChange;
(window as any).teSavePetConfig = teSavePetConfig;
(window as any).teNavUp = teNavUp;
(window as any).teNavDown = teNavDown;
(window as any).saveCurrentTeam = saveCurrentTeam;
(window as any).backToTeamList = backToTeamList;
(window as any).exportPets = exportPets;
(window as any).importPets = importPets;
(window as any).exportSkills = exportSkills;
(window as any).importSkills = importSkills;

// ===== 全局错误捕获 =====
window.addEventListener('error', (e) => {
  const msg = `[${e.filename?.split('/').pop() || e.filename?.split('\\').pop() || '?'}:${e.lineno}] ${e.message}`;
  console.error(msg);
  const el = document.getElementById('global-error');
  if (el) {
    el.style.display = 'block';
    el.textContent = (el.textContent ? el.textContent + '\n' : '') + msg;
  }
});

// ===== 启动 =====
document.addEventListener('DOMContentLoaded', () => {
  try {
    init();
  } catch (e) {
    console.error('App init error:', e);
    document.body.innerHTML = `<div style="color:red;padding:40px;">应用启动失败: ${e}<br><br>请按 F12 查看控制台，或清除 localStorage 后重试。</div>`;
  }
});
