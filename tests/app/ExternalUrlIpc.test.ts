import {beforeEach, describe, expect, it, vi} from 'vitest';
import ExternalUrlIpc from '../../app/ExternalUrlIpc';

const mocks = vi.hoisted(() => ({
    handler: undefined as ((...args: any[]) => Promise<void>) | undefined,
    openExternal: vi.fn(),
    error: vi.fn()
}));

vi.mock('electron', () => ({
    ipcMain: {
        on: (_channel: string, handler: (...args: any[]) => Promise<void>): void => {
            mocks.handler = handler;
        }
    },
    shell: {openExternal: mocks.openExternal}
}));

vi.mock('../../lib/Logger', () => ({default: {error: mocks.error}}));

const open = async (payload: unknown): Promise<void> => {
    await mocks.handler?.({}, payload);
};

describe('ExternalUrlIpc', () => {
    beforeEach(() => {
        new ExternalUrlIpc();
        mocks.openExternal.mockResolvedValue(undefined);
    });

    it.each([
        'https://github.com/ayuanlmo/qm-transform',
        'https://github.com/ayuanlmo/qm-transform/releases',
        'https://www.zcool.com.cn/u/21673964'
    ])('opens an allowed HTTPS URL: %s', async (url) => {
        await open({url});

        expect(mocks.openExternal).toHaveBeenCalledWith(url);
        expect(mocks.error).not.toHaveBeenCalled();
    });

    it.each([
        'http://github.com/ayuanlmo/qm-transform',
        'ftp://github.com/file',
        'qm-transform://github.com/open',
        'javascript:alert(1)',
        'https://evil.example/github.com',
        'https://github.com.evil.example/path',
        'https://github.com@evil.example/path',
        'https://github.com:8443/path',
        'https://user:password@github.com/path'
    ])('rejects an untrusted URL: %s', async (url) => {
        await open({url});

        expect(mocks.openExternal).not.toHaveBeenCalled();
        expect(mocks.error).toHaveBeenCalled();
    });

    it.each([undefined, null, 'https://github.com', {}, {url: 1}])(
        'rejects malformed IPC payloads without rejecting the handler promise: %j',
        async (payload) => {
            await expect(open(payload)).resolves.toBeUndefined();

            expect(mocks.openExternal).not.toHaveBeenCalled();
            expect(mocks.error).toHaveBeenCalled();
        }
    );
});
