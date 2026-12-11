import '@testing-library/jest-dom/vitest';
import {cleanup} from '@testing-library/react';
import {afterEach, vi} from 'vitest';
import {testConfig} from './fixtures/config';

if (typeof window !== 'undefined' && !window.matchMedia) {
    Object.defineProperty(window, 'matchMedia', {
        writable: true,
        value: vi.fn().mockImplementation((query: string) => ({
            matches: false,
            media: query,
            onchange: null,
            addListener: vi.fn(),
            removeListener: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            dispatchEvent: vi.fn()
        }))
    });
}

if (typeof window !== 'undefined' && !window.qm) {
    Object.defineProperty(window, 'qm', {
        configurable: true,
        writable: true,
        value: {
            system: {
                platform: 'win32',
                arch: 'x64',
                osType: 'Windows_NT',
                osRelease: 'test',
                username: 'test',
                homedir: 'C:\\Users\\test',
                tmpdir: 'C:\\Temp'
            },
            paths: {
                appHomeDir: 'C:\\Users\\test\\AppData\\Local\\QM-Transform',
                configFile: 'C:\\Users\\test\\AppData\\Local\\QM-Transform\\config\\Conf.t.json',
                tempDir: 'C:\\Temp\\QM-Transform',
                outputDir: 'C:\\Users\\test\\AppData\\Local\\QM-Transform\\output'
            },
            versions: {node: '22', electron: '35', chrome: '134', v8: '13'},
            config: {
                get: vi.fn(() => testConfig),
                save: vi.fn().mockResolvedValue(testConfig)
            },
            temp: {info: vi.fn().mockResolvedValue({size: 0, total: 0}), clear: vi.fn().mockResolvedValue(undefined)},
            frame: {setZoomFactor: vi.fn()},
            files: {onDrop: vi.fn(() => vi.fn())},
            ipc: {send: vi.fn(), invoke: vi.fn(), on: vi.fn(() => vi.fn())},
            uuid: {create: vi.fn(() => '00000000-0000-4000-8000-000000000000')}
        }
    });
}

afterEach(() => cleanup());
