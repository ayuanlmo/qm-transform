import {FluentProvider} from "@fluentui/react-components";
import * as React from "react";
import {useEffect} from "react";
import {useMainEventListener, useTheme} from "./bin/Hooks";
import {useDispatch, useSelector} from "react-redux";
import {RootState} from "./store";
import MainApp from "./App.main";
import "./lib/Theme";
import {appDarkTheme, appLightTheme} from "./lib/Theme";
import {generateMediaFileId, getLocalPathForFile} from "./utils";
import {sendIpcMessage} from "./bin/IPC";
import {setAppVersion, setCurrentSettingConfig} from "./store/AppStore";
import {getLocalConfig, mergeConfig} from "./conf/AppConfig";
import {DefaultSettingConfig} from "./conf/DefaultSettingConfig";

/** Whether any task is in progress (processing or paused) */
const hasTaskInProgressSelector = (state: RootState): boolean => {
    const atProcessing: boolean = state.att.currentATTask.some(
        (t: IMediaInfo) => t.status === 'processing' || t.status === 'paused'
    );
    const vtProcessing: boolean = state.vtt.currentVTTask.some(
        (t: IMediaInfo) => t.status === 'processing' || t.status === 'paused'
    );
    const compressProcessing: boolean = state.videoCompress.currentVideoCompressTask.some(
        (t: IMediaInfo) => t.status === 'processing' || t.status === 'paused'
    );

    return atProcessing || vtProcessing || compressProcessing;
};

const App: React.FC = (): React.JSX.Element => {
    const {theme: {appearance}} = useSelector((state: RootState) => state.app.currentSettingConfig);
    const hasTaskInProgress = useSelector(hasTaskInProgressSelector);
    const theme = useTheme(appearance === 'auto', appearance);
    const dispatch = useDispatch();

    useMainEventListener<string>('main:on:get-app-version', (version: string): void => {
        dispatch(setAppVersion(version));
    });

    useEffect((): void => {
        sendIpcMessage('main:on:get-app-version');
    }, []);

    useEffect((): (() => void) => {
        const timer = setTimeout((): void => {
            const merged = mergeConfig(DefaultSettingConfig, getLocalConfig());

            dispatch(setCurrentSettingConfig(merged));
        }, 0);

        return (): void => clearTimeout(timer);
    }, [dispatch]);

    useEffect(() => {
        const handleDragOver = (e: Event): void => e.preventDefault();
        const handleDrop = (e: any): void => {
            e.preventDefault();
            const files: File[] = Array.from(e.dataTransfer?.files ?? []);
            const paths: string[] = files.map((i: File): string => getLocalPathForFile(i) as string);

            sendIpcMessage('main:on:get-media-info', generateMediaFileId(paths));
        };

        document.body.addEventListener('dragover', handleDragOver);
        document.body.addEventListener('drop', handleDrop);
        return (): void => {
            document.body.removeEventListener('dragover', handleDragOver);
            document.body.removeEventListener('drop', handleDrop);
        };
    }, []);

    // Auto-enable prevent low power mode when any task is in progress, disable when all tasks complete
    useEffect((): void => {
        sendIpcMessage('window:on:open-pas', hasTaskInProgress);
    }, [hasTaskInProgress]);

    return (
        <FluentProvider theme={theme === 'dark' ? appDarkTheme : appLightTheme}>
            <MainApp/>
        </FluentProvider>
    );
};

export default App;
