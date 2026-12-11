import {app, net, protocol} from "electron";
import {realpathSync, statSync} from "node:fs";
import path from "node:path";
import {pathToFileURL} from "node:url";
import {appTempDir} from "../lib/Dir";

const SCHEME = "qm-local";
const HOST = "temp";
const TOKEN_PATTERN = /^[A-Za-z0-9_-]+$/;

const isInside = (base: string, candidate: string): boolean => {
    const relative: string = path.relative(base, candidate);

    return relative !== "" &&
        relative !== ".." &&
        !relative.startsWith(`..${path.sep}`) &&
        !path.isAbsolute(relative);
};

const forbidden = (): Response => new Response("Forbidden", {status: 403});
const notFound = (): Response => new Response("Not Found", {status: 404});

export const toAppTempFileURL = (filePath: string): string => {
    const resolvedPath = path.resolve(filePath);
    const token = Buffer.from(resolvedPath, "utf8").toString("base64url");

    return `${SCHEME}://${HOST}/${token}`;
};

const handleRequest = (request: Request): Response | Promise<Response> => {
    const url = new URL(request.url);

    if (url.protocol !== `${SCHEME}:` || url.hostname !== HOST)
        return forbidden();

    const token: string = url.pathname.replace(/^\/+/, "");

    if (!TOKEN_PATTERN.test(token))
        return forbidden();

    const filePath: string = Buffer.from(token, "base64url").toString("utf8");
    const resolvedPath: string = path.resolve(filePath);
    const base: string = path.resolve(appTempDir);

    if (!isInside(base, resolvedPath))
        return forbidden();

    try {
        const realBase: string = realpathSync(base);
        const realPath: string = realpathSync(resolvedPath);

        if (!isInside(realBase, realPath) || !statSync(realPath).isFile())
            return forbidden();

        return net.fetch(pathToFileURL(realPath).toString());
    } catch {
        return notFound();
    }
};

export const registerAppTempFileProtocol = (): void => {
    protocol.registerSchemesAsPrivileged([
        {
            scheme: SCHEME,
            privileges: {
                standard: true,
                secure: true,
                stream: true,
                supportFetchAPI: true
            }
        }
    ]);

    app.whenReady().then((): void => {
        protocol.handle(SCHEME, handleRequest);
    });
};
