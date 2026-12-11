import {existsSync} from "node:fs";
import {IpcMainEvent} from "electron";
import {spawn} from "node:child_process";
import {platform} from "node:os";
import {pathToFileURL} from "node:url";
import Logger from "../lib/Logger";
import AppConf from "./AppConf";

const launchPlayer = (command: string, args: string[]): void => {
    try {
        const child = spawn(command, args, {
            detached: true,
            stdio: 'ignore',
            windowsHide: false
        });

        child.once('error', (error): void => {
            Logger.error('[MediaPlayerIpc] failed to launch player:', error);
        });
        child.unref();
    } catch (error) {
        Logger.error('[MediaPlayerIpc] failed to launch player:', error);
    }
};

const Player = (mediaPath: string, ctx: IpcMainEvent): void => {
    const {playerPath, playerType} = AppConf?.player ?? {};

    if (!playerPath || !existsSync(playerPath))
        return ctx.reply('main:on:player-not-exists', '');

    if (!existsSync(mediaPath))
        return ctx.reply('main:on:player-file-not-exists', '');

    const isVlc: boolean = playerType === 'vlc';
    const mediaArgument: string = isVlc ? pathToFileURL(mediaPath).href : mediaPath;

    if (platform() === 'darwin' && /\.app$/i.test(playerPath)) {
        const args: string[] = ['-a', playerPath, mediaArgument];

        if (isVlc) args.push('--args', '--fullscreen');

        launchPlayer('open', args);
        return;
    }

    launchPlayer(playerPath, isVlc ? [mediaArgument, '--fullscreen'] : [mediaArgument]);
};

export default Player;
