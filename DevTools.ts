import {homedir, platform} from "node:os";
import {existsSync, readdirSync} from "node:fs";
import {join} from "node:path";

const homeDir: string = homedir();

/**
 * 获取本地浏览器扩展的存储路径
 */
const getLocalBrowserExtensionsPath = (): string => {
    const currentPlatform = platform();

    if (currentPlatform === 'win32')
        return join(homeDir, 'AppData', 'Local', 'Microsoft', 'Edge', 'User Data', 'Default', 'Extensions');
    if (currentPlatform === 'darwin')
        return join(homeDir, 'Library', 'Application Support', 'Microsoft Edge', 'Default', 'Extensions');
    if (currentPlatform === 'linux')
        return join(homeDir, '.config', 'microsoft-edge', 'Default', 'Extensions');

    return '';
};

const TARGET_EXTENSIONS = [
    'gpphkfbcpidddadnkolkpfckpihlkkil', // React DevTools
    'nnkgneoiohoecpdiaponcejilbhhikei' // Redux DevTools
] as const;

/**
 * 获取指定扩展的最新版本路径
 */
const getLatestExtensionPath = (extensionId: string): string | null => {
    const browserExtensionsPath = getLocalBrowserExtensionsPath();

    if (!browserExtensionsPath) return null;

    const extensionPath = join(browserExtensionsPath, extensionId);

    if (!existsSync(extensionPath)) return null;

    try {
        const dirents = readdirSync(extensionPath, {withFileTypes: true});

        const versions = dirents
            .filter(dirent => dirent.isDirectory())
            .map(dirent => dirent.name)
            .sort((a, b) => {
                const aParts = a.split('.').map(Number);
                const bParts = b.split('.').map(Number);

                for (let i = 0; i < Math.max(aParts.length, bParts.length); i += 1) {
                    const diff = (bParts[i] || 0) - (aParts[i] || 0);

                    if (diff !== 0) return diff;
                }
                return 0;
            });

        if (versions.length === 0) return null;

        return join(extensionPath, versions[0]);
    } catch (error) {
        console.error(error);
        return null;
    }
};

// 收集所有找到的扩展路径
const extensionsPaths: string[] = process.env.NODE_ENV === "development" ? TARGET_EXTENSIONS
    .map(id => getLatestExtensionPath(id))
    .filter((path): path is string => path !== null) : [];

export default extensionsPaths;