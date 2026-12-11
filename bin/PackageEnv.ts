import {platform} from "node:os";

export const isMicrosoftStorePackaged = (): boolean => {
    if (platform() !== 'win32') return false;

    return process.windowsStore === true;
};
