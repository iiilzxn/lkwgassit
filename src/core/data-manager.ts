/**
 * DataManager - 单例模式
 * 程序启动时一次性加载所有JSON文件到内存
 */
import * as fs from 'fs';
import * as path from 'path';
import { Pet, Skill, Element, Nature, Team } from './types';
import { calcTotalBaseStats } from './ability-calc';

class DataManager {
  private static instance: DataManager;

  private elements: Element[] = [];
  private elementMatrix: number[][] = [];
  private natures: Record<string, Nature> = {};
  private pets: Map<string, Pet> = new Map();
  private skills: Map<string, Skill> = new Map();
  private teams: Team[] = [];

  private dataDir: string;

  private constructor() {
    // 数据目录：开发时在 src/data，编译后在 dist/data
    this.dataDir = path.join(__dirname, '..', 'data');

    // 尝试多个可能路径
    if (!fs.existsSync(this.dataDir)) {
      this.dataDir = path.join(__dirname, '..', '..', 'src', 'data');
    }
  }

  static getInstance(): DataManager {
    if (!DataManager.instance) {
      DataManager.instance = new DataManager();
    }
    return DataManager.instance;
  }

  /** 初始化：加载所有JSON数据 */
  loadAll(): void {
    this.loadElements();
    this.loadNatures();
    this.loadPets();
    this.loadSkills();
  }

  private loadElements(): void {
    try {
      const raw = fs.readFileSync(path.join(this.dataDir, 'elements.json'), 'utf-8');
      const data = JSON.parse(raw);
      this.elements = data.elements;
      this.elementMatrix = data.matrix;
      console.log(`[DataManager] Loaded ${this.elements.length} elements`);
    } catch (e) {
      console.error('[DataManager] Failed to load elements.json:', e);
    }
  }

  private loadNatures(): void {
    try {
      const raw = fs.readFileSync(path.join(this.dataDir, 'natures.json'), 'utf-8');
      const data = JSON.parse(raw);
      this.natures = data.natures;
      console.log(`[DataManager] Loaded ${Object.keys(this.natures).length} natures`);
    } catch (e) {
      console.error('[DataManager] Failed to load natures.json:', e);
    }
  }

  private loadPets(): void {
    try {
      const petsPath = path.join(this.dataDir, 'pets.json');
      if (fs.existsSync(petsPath)) {
        const raw = fs.readFileSync(petsPath, 'utf-8');
        const data: Pet[] = JSON.parse(raw);
        for (const pet of data) {
          this.pets.set(pet.id, pet);
        }
        console.log(`[DataManager] Loaded ${this.pets.size} pets`);
      } else {
        console.log('[DataManager] No pets.json found, starting empty');
      }
    } catch (e) {
      console.error('[DataManager] Failed to load pets.json:', e);
    }
  }

  private loadSkills(): void {
    try {
      const skillsPath = path.join(this.dataDir, 'skills.json');
      if (fs.existsSync(skillsPath)) {
        const raw = fs.readFileSync(skillsPath, 'utf-8');
        const data: Skill[] = JSON.parse(raw);
        for (const skill of data) {
          this.skills.set(skill.id, skill);
        }
        console.log(`[DataManager] Loaded ${this.skills.size} skills`);
      } else {
        console.log('[DataManager] No skills.json found, starting empty');
      }
    } catch (e) {
      console.error('[DataManager] Failed to load skills.json:', e);
    }
  }

  // ===== 查询API =====

  getElements(): Element[] { return this.elements; }

  getElementMatrix(): number[][] { return this.elementMatrix; }

  getNatures(): Record<string, Nature> { return this.natures; }

  getNatureList(): { name: string; boost: string; nerf: string }[] {
    return Object.entries(this.natures).map(([name, n]) => ({
      name,
      boost: n.boost,
      nerf: n.nerf,
    }));
  }

  getPets(): Pet[] {
    return Array.from(this.pets.values());
  }

  getPet(id: string): Pet | undefined {
    return this.pets.get(id);
  }

  getSkills(): Skill[] {
    return Array.from(this.skills.values());
  }

  getSkill(id: string): Skill | undefined {
    return this.skills.get(id);
  }

  getSkillsByElement(elementId: string): Skill[] {
    return this.getSkills().filter(s => s.type === elementId);
  }

  getSkillsByCategory(category: string): Skill[] {
    return this.getSkills().filter(s => s.category === category);
  }

  // ===== 修改API（添加/删除/更新） =====

  addPet(pet: Pet): void {
    this.pets.set(pet.id, pet);
    this.savePets();
  }

  updatePet(id: string, updates: Partial<Pet>): boolean {
    const pet = this.pets.get(id);
    if (!pet) return false;
    // Recalculate total
    const updated = { ...pet, ...updates };
    if (updates.base_stats) {
      updated.base_stats = { ...pet.base_stats, ...updates.base_stats };
      updated.base_stats.total = calcTotalBaseStats(updated.base_stats);
    }
    this.pets.set(id, updated);
    this.savePets();
    return true;
  }

  deletePet(id: string): boolean {
    const result = this.pets.delete(id);
    if (result) this.savePets();
    return result;
  }

  addSkill(skill: Skill): void {
    this.skills.set(skill.id, skill);
    this.saveSkills();
  }

  updateSkill(id: string, updates: Partial<Skill>): boolean {
    const skill = this.skills.get(id);
    if (!skill) return false;
    this.skills.set(id, { ...skill, ...updates });
    this.saveSkills();
    return true;
  }

  deleteSkill(id: string): boolean {
    const result = this.skills.delete(id);
    if (result) this.saveSkills();
    return result;
  }

  getTeams(): Team[] { return this.teams; }
  setTeams(teams: Team[]): void { this.teams = teams; }


  // ===== 持久化 =====

  private savePets(): void {
    try {
      const data = JSON.stringify(this.getPets(), null, 2);
      fs.writeFileSync(path.join(this.dataDir, 'pets.json'), data, 'utf-8');
    } catch (e) {
      console.error('[DataManager] Failed to save pets.json:', e);
    }
  }

  private saveSkills(): void {
    try {
      const data = JSON.stringify(this.getSkills(), null, 2);
      fs.writeFileSync(path.join(this.dataDir, 'skills.json'), data, 'utf-8');
    } catch (e) {
      console.error('[DataManager] Failed to save skills.json:', e);
    }
  }
}

export default DataManager;
