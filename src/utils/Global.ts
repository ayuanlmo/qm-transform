import type {IQMBridge} from "../../shared/preload";

export const qm: IQMBridge = (globalThis as typeof globalThis & { qm: IQMBridge }).qm;

export const pathParse = (path: string): string => {
    return path.replace(/\\/g, '\\\\');
};

export default {qm, pathParse};
