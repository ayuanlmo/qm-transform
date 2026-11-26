import * as React from "react";
import {
    ForwardedRef,
    forwardRef,
    ForwardRefExoticComponent,
    RefAttributes,
    useEffect,
    useImperativeHandle,
    useRef,
    useState
} from "react";
import Dialog from "../FluentTemplates/Dialog";
import {Button, Divider, Link, Tag, Text} from "@fluentui/react-components";
import {useTranslation} from "react-i18next";
import {useMainEventListener} from "../../bin/Hooks";
import AppLicenseNotices, {IAppLicenseNoticesProps} from "./AppLicenseNotices";
import {openExternalUrl} from "../../utils";
import AppConfig from "../../conf/AppConfig";
import {useSelector} from "react-redux";
import {RootState} from "../../store";
import {sendIpcMessage} from "../../bin/IPC";
import Global from "../../utils/Global";
import type OS from "node:os";

const os = Global.requireNodeModule<typeof OS>("os");

export interface IAboutRef {
    open: () => void;
}

const About: ForwardRefExoticComponent<RefAttributes<IAboutRef>> = forwardRef((_props: {}, ref: ForwardedRef<IAboutRef>): React.JSX.Element => {
    const {t} = useTranslation();
    const [visible, setVisible] = useState(false);
    const [managedByStore, setManagedByStore] = useState(false);
    const appLicenseNoticesRef = useRef<IAppLicenseNoticesProps>(null);
    const {appName} = AppConfig;
    const appVersion: string = useSelector((state: RootState): string => state.app.appVersion);

    // MSIX 通道没有自更新：主进程不实例化 AppUpdate，这里把"检查更新"换成商店管理的说明
    useMainEventListener<{ managedByStore: boolean }>('main:on:update-mode', (data): void => {
        setManagedByStore(data.managedByStore);
    });

    useEffect((): void => {
        sendIpcMessage('main:on:get-update-mode');
    }, []);

    const open = () => {
        setVisible(!visible);
    };

    useImperativeHandle(ref, (): IAboutRef => ({
        open
    }));

    useMainEventListener('window:open-about', (): void => {
        open();
    });

    return (
        <Dialog
            title={""}
            open={visible}
            onClose={open}
            surface={
                <div className="app-about">
                    <div className="icon">
                        <img src={window.location.protocol === 'file:' ? './icon.svg' : '/icon.svg'} alt="App Icon"/>
                    </div>
                    <h1 className="app-about-name">{appName}</h1>
                    <p className="app-about-version">
                        App Version: {appVersion || '--'}
                        <Tag
                            style={{
                                marginLeft: '.5rem'
                            }}
                            selected
                            size={'extra-small'}
                        >
                            {AppConfig.arch.toUpperCase()}
                        </Tag>
                    </p>
                    <div className="app-about-runtime">
                        <Text as="p" size={200} block>
                            OS: {os.type()} / {os.release()}
                        </Text>
                        <Text as="p" size={200} block>
                            Node.js: {process.versions.node}
                        </Text>
                        <Text as="p" size={200} block>
                            Electron: {process.versions.electron ?? '—'}
                        </Text>
                        <Text as="p" size={200} block>
                            Chromium: {process.versions.chrome ?? '—'}
                        </Text>
                        <Text as="p" size={200} block>
                            V8: {process.versions.v8 ?? '—'}
                        </Text>
                        <Text as="p" size={200} block>
                            User: {os.userInfo().username}
                        </Text>
                    </div>
                    <div className="app-about-update">
                        {managedByStore
                            ? <Text as="p" size={200} block>{t('about.updateManagedByStore')}</Text>
                            : <Button onClick={(): void => {
                                sendIpcMessage('main:on:check-for-updates');
                            }}>{t('about.checkForUpdate')}</Button>
                        }
                    </div>
                    <div className={'app-about-license'}>
                        <AppLicenseNotices ref={appLicenseNoticesRef}/>
                        <Link onClick={(): void => {
                            appLicenseNoticesRef.current?.open();
                        }}>
                            {t('about.licenseAndOpenSourceNotices')}
                        </Link>
                    </div>
                    <Divider/>
                    <div className="app-about-repository">
                        <p>
                            <Link onClick={(): void => {
                                openExternalUrl(AppConfig.authorGitHubHome);
                            }}>
                                @ayuanlmo
                            </Link>
                        </p>
                        <p>
                            <Link onClick={(): void => {
                                openExternalUrl(AppConfig.appRepository);
                            }}>
                                {t('about.viewOnGithub')}
                            </Link>
                        </p>
                        <p>
                            <Link onClick={(): void => {
                                openExternalUrl('https://www.zcool.com.cn/u/21673964');
                            }}>
                                @listen_风语（{t('about.designer')}）
                            </Link>
                        </p>
                    </div>
                </div>
            }
        />
    );
});

About.displayName = 'About';

export default About;
