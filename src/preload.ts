import { contextBridge, ipcRenderer } from 'electron';

/**
 * Preload script - 安全暴露API给渲染进程
 */
contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  versions: {
    node: process.versions.node,
    electron: process.versions.electron,
  },
  // 数据操作通过IPC
  invoke: (channel: string, ...args: unknown[]) => ipcRenderer.invoke(channel, ...args),
  on: (channel: string, callback: (...args: unknown[]) => void) => {
    ipcRenderer.on(channel, (_event, ...args) => callback(...args));
  },
  // 列出 pet_img 目录下的图片
  listPetImages: (): Promise<string[]> => ipcRenderer.invoke('list-pet-images'),
  // 文件导入导出
  saveFileDialog: (defaultName: string, content: string): Promise<{ success: boolean; error?: string }> =>
    ipcRenderer.invoke('export-file', { defaultName, content }),
  openFileDialog: (): Promise<{ success: boolean; error?: string; content?: string }> =>
    ipcRenderer.invoke('import-file', {}),
  // 菜单栏可见性
  setMenuBarVisibility: (visible: boolean): Promise<boolean | null> =>
    ipcRenderer.invoke('set-menu-bar-visibility', visible),
  getMenuBarVisibility: (): Promise<boolean> =>
    ipcRenderer.invoke('get-menu-bar-visibility'),
});
