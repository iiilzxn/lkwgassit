import { app, BrowserWindow, ipcMain, protocol, net, dialog } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import { pathToFileURL } from 'url';

let mainWindow: BrowserWindow | null = null;

// 注册自定义协议（必须在 app.whenReady 之前）
protocol.registerSchemesAsPrivileged([
  { scheme: 'petimg', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

function getPetImgDir(): string {
  // 尝试多个可能路径
  const candidates = [
    path.join(__dirname, 'pet_img'),
    path.join(__dirname, '..', 'src', 'pet_img'),
    path.join(__dirname, '..', '..', 'src', 'pet_img'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(dir)) return dir;
  }
  // 默认返回 dist/pet_img（构建后路径）
  return path.join(__dirname, 'pet_img');
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    resizable: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
    title: '宠物对战模拟器',
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  // F12 切换开发者工具
  mainWindow.webContents.on('before-input-event', (_event, input) => {
    if (input.key === 'F12' && input.type === 'keyDown') {
      mainWindow?.webContents.toggleDevTools();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  // 注册 petimg:// 协议 → 映射到 pet_img 目录
  protocol.handle('petimg', (request) => {
    try {
      const url = new URL(request.url);
      // url.pathname 形如 "/001.png"，去掉开头的 /
      const fileName = url.pathname.replace(/^\//, '');
      const filePath = path.join(getPetImgDir(), fileName);
      return net.fetch(pathToFileURL(filePath).toString());
    } catch {
      return new Response('Not Found', { status: 404 });
    }
  });

  createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow();
  }
});

// ===== IPC handlers =====

/** 列出 pet_img 目录下所有图片文件名 */
ipcMain.handle('list-pet-images', async () => {
  try {
    const dir = getPetImgDir();
    if (!fs.existsSync(dir)) return [];
    const files = fs.readdirSync(dir);
    // 只返回图片文件，排除隐藏文件和 .gitkeep
    const imageExts = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.svg'];
    return files.filter(f => {
      const ext = path.extname(f).toLowerCase();
      return imageExts.includes(ext);
    });
  } catch {
    return [];
  }
});

/** 切换菜单栏显示/隐藏 */
ipcMain.handle('set-menu-bar-visibility', async (_event, visible: boolean) => {
  if (mainWindow) {
    mainWindow.setMenuBarVisibility(visible);
    return visible;
  }
  return null;
});

/** 获取菜单栏可见状态 */
ipcMain.handle('get-menu-bar-visibility', async () => {
  return mainWindow ? mainWindow.isMenuBarVisible() : true;
});

/** 导出文件：弹出保存对话框，写入内容 */
ipcMain.handle('export-file', async (_event, opts: { defaultName: string; content: string }) => {
  if (!mainWindow) return { success: false, error: '无窗口' };
  const result = await dialog.showSaveDialog(mainWindow, {
    defaultPath: opts.defaultName,
    filters: [{ name: '宠物模拟数据', extensions: ['petsim'] }],
  });
  if (result.canceled || !result.filePath) return { success: false, error: '取消保存' };
  try {
    const bom = '﻿'; // UTF-8 BOM，确保记事本正确识别编码
    fs.writeFileSync(result.filePath, bom + opts.content, 'utf-8');
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e?.message || '写入失败' };
  }
});

/** 导入文件：弹出打开对话框，读取内容 */
ipcMain.handle('import-file', async (_event, _opts: {}) => {
  if (!mainWindow) return { success: false, error: '无窗口' };
  const result = await dialog.showOpenDialog(mainWindow, {
    filters: [{ name: '宠物模拟数据', extensions: ['petsim'] }],
    properties: ['openFile'],
  });
  if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
    return { success: false, error: '取消选择' };
  }
  try {
    let content = fs.readFileSync(result.filePaths[0], 'utf-8');
    // 去掉可能的 BOM
    if (content.charCodeAt(0) === 0xFEFF) content = content.slice(1);
    return { success: true, content };
  } catch (e: any) {
    return { success: false, error: e?.message || '读取失败' };
  }
});
