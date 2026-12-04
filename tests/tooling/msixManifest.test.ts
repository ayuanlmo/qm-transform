import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {renderMsixManifest, toWindowsPackageVersion} from '../../scripts/msix-manifest.mjs';

const tempDirs: string[] = [];

const makeTempDir = (): string => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qm-msix-manifest-'));

    tempDirs.push(dir);
    return dir;
};

afterEach(() => {
    for (const dir of tempDirs.splice(0))
        fs.rmSync(dir, {recursive: true, force: true});
});

describe('MSIX manifest rendering', () => {
    it('normalizes package.json versions to Windows package versions', () => {
        expect(toWindowsPackageVersion('2.2.0')).toBe('2.2.0.0');
        expect(toWindowsPackageVersion('v2.2.1')).toBe('2.2.1.0');
        expect(toWindowsPackageVersion('2.2.0.5')).toBe('2.2.0.5');
        expect(() => toWindowsPackageVersion('2.2')).toThrow('Invalid package version');
    });

    it('renders the custom manifest from package metadata', () => {
        const outputPath = path.join(makeTempDir(), 'AppxManifest.xml');
        const renderedPath = renderMsixManifest({outputPath, version: '2.2.0'});
        const rendered = fs.readFileSync(renderedPath, 'utf8');

        expect(rendered).toContain('Name="ayuanlmo.QM-Transform"');
        expect(rendered).toContain('Publisher="CN=56A54446-5F53-4BB5-A40B-063D78E4B992"');
        expect(rendered).toContain('Version="2.2.0.0"');
        expect(rendered).toContain('Executable="app\\QM-Transform.exe"');
        expect(rendered).not.toContain('${packageVersion}');
    });

    it('rejects unknown template variables', () => {
        const dir = makeTempDir();
        const templatePath = path.join(dir, 'template.xml');

        fs.writeFileSync(templatePath, '<Package Version="${unknownVariable}"/>', 'utf8');
        expect(() => renderMsixManifest({
            outputPath: path.join(dir, 'AppxManifest.xml'),
            templatePath,
            version: '2.2.0'
        })).toThrow('Unknown MSIX manifest variable');
    });
});
