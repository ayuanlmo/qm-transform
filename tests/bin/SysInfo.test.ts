import {beforeEach, describe, expect, it, vi} from 'vitest';

const mocks = vi.hoisted(() => ({
    platform: vi.fn(() => 'win32'),
    arch: vi.fn(() => 'x64'),
    graphics: vi.fn(),
    error: vi.fn()
}));

vi.mock('node:os', () => ({
    platform: mocks.platform,
    arch: mocks.arch
}));

vi.mock('systeminformation', () => ({
    graphics: mocks.graphics
}));

vi.mock('../../lib/Logger', () => ({
    default: {error: mocks.error}
}));

const controller = (vendor: string, vram: number | null, bus: string, cores: number | null = null) => ({
    vendor,
    vram,
    bus,
    cores
});

const loadSysInfo = async (platform = 'win32', architecture = 'x64') => {
    vi.resetModules();
    mocks.platform.mockReturnValue(platform);
    mocks.arch.mockReturnValue(architecture);
    return (await import('../../bin/SysInfo')).default;
};

describe('SysInfo.gpuInfo', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('selects the Windows physical GPU with the most VRAM', async () => {
        const SysInfo = await loadSysInfo();

        mocks.graphics.mockResolvedValue({
            controllers: [
                controller('NVIDIA Corporation', 2048, 'PCI'),
                controller('Advanced Micro Devices, Inc.', 4096, 'PCI'),
                controller('Intel Corporation', 0, ''),
                controller('Unknown', 8192, '')
            ]
        });

        await expect(SysInfo.gpuInfo()).resolves.toBe('AMD');
    });

    it('recognizes Intel on Windows', async () => {
        const SysInfo = await loadSysInfo();

        mocks.graphics.mockResolvedValue({
            controllers: [controller('Intel Corporation', 1024, 'PCI')]
        });

        await expect(SysInfo.gpuInfo()).resolves.toBe('Intel');
    });

    it('returns Apple for Apple Silicon without classifying controllers', async () => {
        const SysInfo = await loadSysInfo('darwin', 'arm64');

        mocks.graphics.mockResolvedValue({controllers: []});

        await expect(SysInfo.gpuInfo()).resolves.toBe('Apple');
    });

    it('uses the built-in GPU with cores on Intel Macs', async () => {
        const SysInfo = await loadSysInfo('darwin');

        mocks.graphics.mockResolvedValue({
            controllers: [
                controller('Intel Corporation', null, 'External', null),
                controller('Intel Corporation', null, 'Built-In', 8)
            ]
        });

        await expect(SysInfo.gpuInfo()).resolves.toBe('Intel');
    });

    it('returns unknown on Linux', async () => {
        const SysInfo = await loadSysInfo('linux');

        mocks.graphics.mockResolvedValue({
            controllers: [controller('NVIDIA Corporation', 4096, 'PCI')]
        });

        await expect(SysInfo.gpuInfo()).resolves.toBe('unknown');
    });

    it('logs probe failures and returns unknown', async () => {
        const SysInfo = await loadSysInfo();
        const error = new Error('probe failed');

        mocks.graphics.mockRejectedValue(error);

        await expect(SysInfo.gpuInfo()).resolves.toBe('unknown');
        expect(mocks.error).toHaveBeenCalledWith(error);
    });
});
