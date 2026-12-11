import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {isMicrosoftStorePackaged} from '../../bin/PackageEnv';

const mocks = vi.hoisted(() => ({
    platform: vi.fn()
}));

vi.mock('node:os', () => ({platform: mocks.platform}));

const setWindowsStore = (value: unknown): void => {
    Object.defineProperty(process, 'windowsStore', {
        configurable: true,
        writable: true,
        value
    });
};

describe('PackageEnv.isMicrosoftStorePackaged', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.platform.mockReturnValue('win32');
        delete process.env.LOCALAPPDATA;
    });

    afterEach(() => {
        Reflect.deleteProperty(process, 'windowsStore');
    });

    it('detects the Windows Store only from process.windowsStore', () => {
        setWindowsStore(true);

        expect(isMicrosoftStorePackaged()).toBe(true);
    });

    it('ignores path heuristics when process.windowsStore is undefined', () => {
        process.env.LOCALAPPDATA = 'C:\\Users\\test\\Packages\\QM-Transform\\LocalCache\\Local';
        process.execPath = 'C:\\Program Files\\QM-Transform\\QM-Transform.exe';

        expect(isMicrosoftStorePackaged()).toBe(false);
    });

    it('returns false outside the Windows Store', () => {
        setWindowsStore(undefined);

        expect(isMicrosoftStorePackaged()).toBe(false);
    });

    it('returns false on non-Windows platforms even if the property is set', () => {
        mocks.platform.mockReturnValue('linux');
        setWindowsStore(true);

        expect(isMicrosoftStorePackaged()).toBe(false);
    });
});
