import {beforeEach, describe, expect, it, vi} from 'vitest';
import {pathToFileURL} from 'node:url';
import Player from '../../app/MediaPlayerIpc';

const mocks = vi.hoisted(() => ({
    existsSync: vi.fn(),
    spawn: vi.fn(),
    platform: vi.fn(),
    appConf: {player: {playerPath: '', playerType: ''}} as {
        player: { playerPath: string; playerType: string }
    },
    reply: vi.fn(),
    error: vi.fn()
}));

vi.mock('node:fs', () => ({existsSync: mocks.existsSync}));
vi.mock('node:child_process', () => ({spawn: mocks.spawn}));
vi.mock('node:os', () => ({platform: mocks.platform}));
vi.mock('electron', () => ({}));
vi.mock('../../lib/Logger', () => ({default: {error: mocks.error}}));
vi.mock('../../app/AppConf', () => ({default: mocks.appConf}));

const ctx = {reply: mocks.reply} as any;

const makeChild = () => ({unref: vi.fn(), once: vi.fn()});

describe('MediaPlayerIpc', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.platform.mockReturnValue('linux');
        mocks.existsSync.mockReturnValue(true);
        mocks.spawn.mockReturnValue(makeChild());
        mocks.appConf.player = {playerPath: '/usr/bin/vlc', playerType: 'vlc'};
    });

    it('passes Linux shell metacharacters as one VLC argument instead of shell syntax', () => {
        const mediaPath = '/tmp/$(touch pwn).mp4';

        Player(mediaPath, ctx);

        expect(mocks.spawn).toHaveBeenCalledWith(
            '/usr/bin/vlc',
            [pathToFileURL(mediaPath).href, '--fullscreen'],
            expect.objectContaining({detached: true, stdio: 'ignore'})
        );
    });

    it('passes a quoted custom-player media path without invoking a shell', () => {
        mocks.appConf.player = {playerPath: '/usr/bin/mpv', playerType: 'custom'};
        const mediaPath = '/tmp/a"b.mp4';

        Player(mediaPath, ctx);

        expect(mocks.spawn).toHaveBeenCalledWith(
            '/usr/bin/mpv',
            [mediaPath],
            expect.objectContaining({detached: true, stdio: 'ignore'})
        );
    });

    it('uses open -a for macOS application bundles', () => {
        mocks.platform.mockReturnValue('darwin');
        mocks.appConf.player = {
            playerPath: '/Applications/VideoLAN/VLC.app',
            playerType: 'vlc'
        };
        const mediaPath = '/tmp/a$(id).mp4';

        Player(mediaPath, ctx);

        expect(mocks.spawn).toHaveBeenCalledWith(
            'open',
            ['-a', '/Applications/VideoLAN/VLC.app', pathToFileURL(mediaPath).href, '--args', '--fullscreen'],
            expect.objectContaining({detached: true, stdio: 'ignore'})
        );
    });

    it('reports a missing player without starting a process', () => {
        mocks.existsSync.mockReturnValue(false);

        Player('/tmp/video.mp4', ctx);

        expect(mocks.reply).toHaveBeenCalledWith('main:on:player-not-exists', '');
        expect(mocks.spawn).not.toHaveBeenCalled();
    });
});
