/**
 * @class TaskIpc
 * @constructor
 * @author ayuanlmo
 * @description Task-related IPC handlers
 */
import {ipcMain, IpcMainEvent} from "electron";
import TransformVideo from "../bin/TransformVideo";
import TransformAudio from "../bin/TransformAudio";
import ExtractAudio from "../bin/ExtractAudio";
import ConcatVideo, {IConcatPayload} from "../bin/ConcatVideo";
import taskManager from "../bin/TaskManager";
import Logger from "../lib/Logger";
import Media from "../bin/Media";
import {existsSync} from "node:fs";
import {isValidCompressionRate} from "../shared/videoCompress";

const guard = (
    ctx: IpcMainEvent,
    taskId: string,
    baseName: string,
    mediaFile: string,
    run: () => void | Promise<void>
): void => {
    const reportError = (e: unknown): void => {
        const message: string = (e as Error)?.message ?? String(e);

        Logger.error(`[TaskIpc] failed to start task ${taskId}: ${message}`);
        ctx.reply('main:on:error', {type: 'task-create-failed', message, mediaFile});
        ctx.reply('main:on:task-end', {id: taskId, error: true, baseName, errorMessage: message});
    };

    try {
        const started: void | Promise<void> = run();

        if (started && typeof (started as Promise<void>).catch === 'function')
            (started as Promise<void>).catch(reportError);
    } catch (e) {
        reportError(e);
    }
};

class TaskIpc {
    constructor() {
        this.initHandles();
    }

    private initHandles(): void {
        ipcMain.on('main:on:task-create:video-media-transform', (ctx: IpcMainEvent, mediaInfo: IMediaInfo): void => {
            guard(ctx, mediaInfo?.id ?? '', mediaInfo?.baseName ?? '', mediaInfo?.fullPath ?? '',
                (): Promise<void> => TransformVideo.transformVideoMedia(mediaInfo, ctx));
        });
        ipcMain.on('main:on:task-create:video-compress', (ctx: IpcMainEvent, mediaInfo: IMediaInfo): void => {
            guard(ctx, mediaInfo?.id ?? '', mediaInfo?.baseName ?? '', mediaInfo?.fullPath ?? '',
                (): Promise<void> => {
                    if (!mediaInfo || typeof mediaInfo !== 'object')
                        throw new Error('Invalid video compression task.');
                    if (typeof mediaInfo.id !== 'string' || !mediaInfo.id.trim())
                        throw new Error('Video compression task ID is missing.');
                    if (typeof mediaInfo.fullPath !== 'string' || !mediaInfo.fullPath.trim() || !existsSync(mediaInfo.fullPath))
                        throw new Error('The source video file does not exist.');
                    if (!mediaInfo.mediaInfo || !Media.targetIs(mediaInfo.mediaInfo, 'video'))
                        throw new Error('The selected file does not contain a video stream.');
                    if (!isValidCompressionRate(mediaInfo.compressionRate))
                        throw new Error('Compression rate must be a finite number between 0 and 100.');
                    if (!mediaInfo.optFormat && (!mediaInfo.format || mediaInfo.format === 'unknown'))
                        throw new Error('The source video container could not be determined.');

                    return TransformVideo.transformVideoMedia(mediaInfo, ctx);
                });
        });
        ipcMain.on('main:on:task-create:audio-media-transform', (ctx: IpcMainEvent, mediaInfo: IMediaInfo): void => {
            guard(ctx, mediaInfo?.id ?? '', mediaInfo?.baseName ?? '', mediaInfo?.fullPath ?? '', (): void => {
                TransformAudio.transformAudioMedia(mediaInfo, ctx);
            });
        });
        ipcMain.on('main:on:task-create:audio-extract', (ctx: IpcMainEvent, mediaInfo: IMediaInfo): void => {
            guard(ctx, mediaInfo?.id ?? '', mediaInfo?.baseName ?? '', mediaInfo?.fullPath ?? '', (): void => {
                if (!mediaInfo || typeof mediaInfo !== 'object')
                    throw new Error('Invalid audio extraction task.');
                if (typeof mediaInfo.id !== 'string' || !mediaInfo.id.trim())
                    throw new Error('Audio extraction task ID is missing.');
                if (typeof mediaInfo.fullPath !== 'string' || !mediaInfo.fullPath.trim() || !existsSync(mediaInfo.fullPath))
                    throw new Error('The source video file does not exist.');
                if (!mediaInfo.mediaInfo || !Media.targetIs(mediaInfo.mediaInfo, 'video'))
                    throw new Error('The selected file is not a video.');
                if (!(mediaInfo.mediaInfo.streams ?? []).some((stream): boolean => stream.codec_type === 'audio'))
                    throw new Error('The selected file does not contain an audio stream.');

                ExtractAudio.extractAudioMedia(mediaInfo, ctx);
            });
        });
        ipcMain.on('main:on:task-create:video-concat', (ctx: IpcMainEvent, payload: IConcatPayload): void => {
            const mediaFile: string = payload?.items?.[0]?.fullPath ?? '';

            guard(ctx, payload?.concatTaskId ?? '', '', mediaFile, (): void => {
                ConcatVideo.concat(payload, ctx);
            });
        });
        ipcMain.on('main:on:task-pause', async (ctx: IpcMainEvent, taskId: string): Promise<void> => {
            const success: boolean = await taskManager.pauseTask(taskId);

            ctx.reply('main:on:task-paused', {id: taskId, success});
        });
        ipcMain.on('main:on:task-resume', async (ctx: IpcMainEvent, taskId: string): Promise<void> => {
            const success: boolean = await taskManager.resumeTask(taskId);

            ctx.reply('main:on:task-resumed', {id: taskId, success});
        });
        ipcMain.on('main:on:task-cancel', async (ctx: IpcMainEvent, taskId: string): Promise<void> => {
            const success: boolean = await taskManager.cancelTask(taskId);

            ctx.reply('main:on:task-cancelled', {id: taskId, success});
        });
    }
}

export default TaskIpc;
