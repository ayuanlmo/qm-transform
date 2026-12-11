import {sendIpcMessage} from "../bin/IPC";
import {qm} from "./Global";
import type {ITempFileInfo} from "../../shared/preload";

export const appTempFileInfo = (): Promise<ITempFileInfo> => {
    return qm.temp.info();
};

export const deleteAppleTempFiles = (): Promise<void> => {
    return qm.temp.clear();
};

export const selectMediaFiles = () => {
    sendIpcMessage('window:on:select-media-file');
};

export const getUUID = (): string => {
    return qm.uuid.create();
};

export const generateMediaFileId = (
    files: string[],
    coverType?: 'waveform'
): { id: string; path: string; coverType?: 'waveform' }[] => {
    const media: { id: string; path: string; coverType?: 'waveform'; }[] = [];

    files.forEach((i: string) => {
        media.push({
            id: getUUID(),
            path: i,
            ...coverType ? {coverType} : {}
        });
    });

    return media;
};

export const openExternalUrl = (url: string): void => {
    sendIpcMessage('window:on:open-external-url', {
        url
    });
};

export const formatDuration = (seconds: number): string => {
    const totalSeconds: number = Math.floor(seconds);
    const hours: number = Math.floor(totalSeconds / 3600);
    const minutes: number = Math.floor(totalSeconds % 3600 / 60);
    const secs: number = totalSeconds % 60;
    const pad = (num: number): string => num.toString().padStart(2, '0');

    return `${pad(hours)}:${pad(minutes)}:${pad(secs)}`;
};

export const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0KB';

    const k = 1024;

    if (bytes < k * k)
        return `${Math.floor(bytes / k)}KB`;

    if (bytes < k * k * k)
        return `${(bytes / (k * k)).toFixed(1)}M`;

    return `${(bytes / (k * k * k)).toFixed(1)}G`;
};

export {getShowInSystemFileManagerI18nKey} from './platformI18n';
