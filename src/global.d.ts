import type {IQMBridge} from "../shared/preload";

declare global {
    interface Window {
        qm: IQMBridge;
    }
}

export {};
