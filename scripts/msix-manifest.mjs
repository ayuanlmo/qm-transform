import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

const require = createRequire(import.meta.url);
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packageJson = require('../package.json');

export const MSIX_IDENTITY = process.env.QM_MSIX_IDENTITY ?? 'ayuanlmo.QM-Transform';
export const MSIX_PUBLISHER = process.env.QM_MSIX_PUBLISHER ?? 'CN=56A54446-5F53-4BB5-A40B-063D78E4B992';
export const MSIX_PUBLISHER_DISPLAY_NAME = process.env.QM_MSIX_PUBLISHER_DISPLAY_NAME ?? 'ayuanlmo';
export const MSIX_MANIFEST_TEMPLATE = path.resolve(projectRoot, 'resources', 'msix', 'AppxManifest.xml');
export const MSIX_MANIFEST_OUTPUT = path.resolve(projectRoot, 'dist', 'msix', '.manifest', 'AppxManifest.xml');

const APP_NAME = 'QM-Transform';

const xmlEscape = (value) => String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

export const toWindowsPackageVersion = (version) => {
    const normalized = String(version).trim().replace(/^v/i, '').split('-')[0].split('+')[0];
    const parts = normalized.split('.').map((part) => {
        if (!/^\d+$/.test(part)) throw new Error(`Invalid package version: ${version}`);
        return Number.parseInt(part, 10);
    });

    if (parts.length < 3 || parts.length > 4) throw new Error(`Invalid package version: ${version}`);

    while (parts.length < 4) parts.push(0);
    return parts.join('.');
};

export const renderMsixManifest = ({
                                       outputPath = MSIX_MANIFEST_OUTPUT,
                                       templatePath = MSIX_MANIFEST_TEMPLATE,
                                       version = packageJson.version,
                                       targetArch = 'x64'
                                   } = {}) => {
    const template = fs.readFileSync(templatePath, 'utf8');
    const values = {
        packageVersion: toWindowsPackageVersion(version),
        packageIdentity: MSIX_IDENTITY,
        publisher: MSIX_PUBLISHER,
        publisherDisplayName: MSIX_PUBLISHER_DISPLAY_NAME,
        packageDisplayName: APP_NAME,
        appDisplayName: APP_NAME,
        appExecutable: `app\\${APP_NAME}.exe`,
        packageBackgroundColor: 'transparent',
        packageMinOSVersion: '10.0.17763.0',
        packageMaxOSVersionTested: '10.0.26200.0',
        targetArch
    };
    const rendered = template.replace(/\$\{([A-Za-z][A-Za-z0-9]*)\}/g, (_, key) => {
        if (!(key in values)) throw new Error(`Unknown MSIX manifest variable: ${key}`);
        return xmlEscape(values[key]);
    });

    fs.mkdirSync(path.dirname(outputPath), {recursive: true});
    fs.writeFileSync(outputPath, rendered, 'utf8');
    return outputPath;
};
