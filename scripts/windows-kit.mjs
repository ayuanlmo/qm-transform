import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

const VERSION_PATTERN = /^\d+\.\d+\.\d+\.\d+$/;

const registryRoots = () => {
    if (process.platform !== 'win32') return [];

    const keys = [
        'HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows Kits\\Installed Roots',
        'HKLM\\SOFTWARE\\Microsoft\\Windows Kits\\Installed Roots'
    ];
    const roots = [];

    for (const key of keys) {
        const result = spawnSync('reg.exe', ['query', key, '/v', 'KitsRoot10'], {encoding: 'utf8'});

        if (result.status !== 0) continue;

        const match = /KitsRoot10\s+REG_SZ\s+(.+)$/im.exec(result.stdout ?? '');

        if (match) roots.push(match[1].trim());
    }
    return roots;
};

const environmentRoots = () => [
    process.env.QM_WINDOWS_KIT_ROOT,
    process.env['ProgramFiles(x86)'] && path.join(process.env['ProgramFiles(x86)'], 'Windows Kits', '10'),
    process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'Windows Kits', '10')
].filter(Boolean);

const normalizeBinDir = (value, arch) => {
    const candidates = [
        value,
        path.join(value, arch),
        path.join(value, 'bin', value, arch)
    ];

    return candidates.find((candidate) => VERSION_PATTERN.test(path.basename(path.dirname(candidate))) ||
        path.basename(candidate) === arch);
};

const hasTools = (binDir, tools) => tools.every((tool) => fs.existsSync(path.join(binDir, tool)));

const versionOf = (binDir) => path.basename(path.dirname(binDir));

const compareVersions = (a, b) => {
    const left = a.split('.').map((part) => Number.parseInt(part, 10) || 0);
    const right = b.split('.').map((part) => Number.parseInt(part, 10) || 0);

    for (let i = 0; i < 4; i += 1) {
        if ((left[i] ?? 0) !== (right[i] ?? 0)) return (left[i] ?? 0) - (right[i] ?? 0);
    }
    return 0;
};

export const findWindowsKitBin = ({
                                      arch = 'x64',
                                      version,
                                      requiredTools = ['makeappx.exe', 'makepri.exe']
                                  } = {}) => {
    if (process.platform !== 'win32') return undefined;

    const explicitPath = process.env.QM_WINDOWS_KIT_PATH;

    if (explicitPath) {
        const binDir = normalizeBinDir(explicitPath, arch);

        return binDir && hasTools(binDir, requiredTools)
            ? {binDir, version: versionOf(binDir), arch}
            : undefined;
    }

    const roots = [...registryRoots(), ...environmentRoots()]
        .filter((root, index, values) => values.indexOf(root) === index);
    const candidates = [];

    for (const root of roots) {
        const binRoot = path.join(root, 'bin');
        const versions = version
            ? [version]
            : fs.existsSync(binRoot)
                ? fs.readdirSync(binRoot).filter((entry) => VERSION_PATTERN.test(entry))
                : [];

        for (const entry of versions) {
            const binDir = path.join(binRoot, entry, arch);

            if (hasTools(binDir, requiredTools)) candidates.push(binDir);
        }
    }

    candidates.sort((a, b) => compareVersions(versionOf(a), versionOf(b)));

    if (candidates.length === 0) return undefined;

    const binDir = candidates[candidates.length - 1];

    return {binDir, version: versionOf(binDir), arch};
};

export const getWindowsKitRoots = () => [...registryRoots(), ...environmentRoots()]
    .filter((root, index, values) => values.indexOf(root) === index);
