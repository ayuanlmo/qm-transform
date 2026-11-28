import {qm} from "../utils/Global";
import {useEffect, useState} from "react";

export type TMainChannelName = `${string}:${string}`;

const useMainEventListener = <T>(channel: TMainChannelName, cb: (data: T) => void): void => {
    useEffect(() => {
        const handler = (data: T): void => {
            cb(data);
        };

        return qm.ipc.on(channel, handler);
    }, [channel, cb]);
};

const useTheme = (auto = false, appearance: TThemeType): TThemeType => {
    const [theme, setTheme] = useState<TThemeType>(
        window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
    );

    useEffect((): void => {
        document.body.classList.toggle('dark-mode', theme === 'dark');
        document.body.classList.toggle('light-mode', theme !== 'dark');
    }, [theme]);

    useEffect((): void => {
        if (appearance === 'auto') {
            const isDark: boolean = window.matchMedia('(prefers-color-scheme: dark)').matches;

            setTheme(isDark ? 'dark' : 'light');
        } else
            setTheme(appearance);
    }, [auto, appearance]);

    // 仅在 appearance === 'auto' 时跟随系统主题变化
    useEffect(() => {
        const handler = ({darkMode}: { darkMode: boolean }): void => {
            if (appearance === 'auto')
                setTheme(darkMode ? 'dark' : 'light');
        };

        return qm.ipc.on('os:theme-change', handler);
    }, [appearance]);

    return theme;
};

export {
    useMainEventListener,
    useTheme
};
