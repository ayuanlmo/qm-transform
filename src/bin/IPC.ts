import {qm} from "../utils/Global";
import type {IpcListener} from "../../shared/preload";

export const sendIpcMessage = (channel: string, ...args: unknown[]): void => {
    qm.ipc.send(channel, ...args);
};

export const invokeIpcMessage = <T = unknown>(channel: string, ...args: unknown[]): Promise<T> => {
    return qm.ipc.invoke<T>(channel, ...args);
};

export const onIpcMessage = (channel: string, listener: IpcListener): (() => void) => {
    return qm.ipc.on(channel, listener);
};
