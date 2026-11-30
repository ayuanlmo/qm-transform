import {watchFile} from "node:fs";
import {resolve} from "node:path";
import {appConfigDir} from "../lib/Dir";
import {getLocalConfigAsMain} from "../bin/Conf";

const configFile: string = resolve(appConfigDir, 'Conf.t.json');

let appConf: IDefaultSettingConfig = getLocalConfigAsMain();

watchFile(configFile, () => {
    appConf = getLocalConfigAsMain();
});

export default new Proxy<Record<keyof IDefaultSettingConfig, any>>(appConf, {
    get(_, prop) {
        return Reflect.get(appConf, prop);
    },
    ownKeys() {
        return Reflect.ownKeys(appConf);
    },
    getOwnPropertyDescriptor(_, prop) {
        return Reflect.getOwnPropertyDescriptor(appConf, prop);
    }
});
