import path from "node:path";
import {pathToFileURL} from "node:url";
import {beforeEach, describe, expect, it, vi} from "vitest";
import {registerAppTempFileProtocol, toAppTempFileURL} from "../../bin/AppTempFileProtocol";

const mocks = vi.hoisted(() => ({
    whenReady: vi.fn(),
    registerSchemesAsPrivileged: vi.fn(),
    handle: vi.fn(),
    fetch: vi.fn(),
    realpathSync: vi.fn(),
    statSync: vi.fn()
}));

vi.mock("electron", () => ({
    app: {whenReady: mocks.whenReady},
    net: {fetch: mocks.fetch},
    protocol: {
        registerSchemesAsPrivileged: mocks.registerSchemesAsPrivileged,
        handle: mocks.handle
    }
}));

vi.mock("node:fs", () => ({
    realpathSync: mocks.realpathSync,
    statSync: mocks.statSync
}));

vi.mock("../../lib/Dir", () => ({appTempDir: "/virtual/qm-temp"}));

const tempFile = path.resolve("/virtual/qm-temp/cover 1.png");

const getHandler = async (): Promise<(request: Request) => Response | Promise<Response>> => {
    const ready = Promise.resolve();

    mocks.whenReady.mockReturnValue(ready);
    registerAppTempFileProtocol();
    await ready;
    await Promise.resolve();

    return mocks.handle.mock.calls[0][1];
};

beforeEach(() => {
    vi.clearAllMocks();
    mocks.whenReady.mockResolvedValue(undefined);
    mocks.realpathSync.mockImplementation((filePath: string): string => filePath);
    mocks.statSync.mockReturnValue({isFile: (): boolean => true});
    mocks.fetch.mockResolvedValue(new Response("ok"));
});

describe("toAppTempFileURL", () => {
    it("encodes the full path so Windows drive letters cannot become the URL host", () => {
        const url = new URL(toAppTempFileURL(tempFile));
        const token = url.pathname.replace(/^\/+/, "");

        expect(url.protocol).toBe("qm-local:");
        expect(url.hostname).toBe("temp");
        expect(Buffer.from(token, "base64url").toString("utf8")).toBe(tempFile);
        expect(url.pathname).not.toContain("cover");
    });
});

describe("app temp file protocol", () => {
    it("registers the privileged scheme before the app is ready", () => {
        registerAppTempFileProtocol();

        expect(mocks.registerSchemesAsPrivileged).toHaveBeenCalledWith([
            {
                scheme: "qm-local",
                privileges: {
                    standard: true,
                    secure: true,
                    stream: true,
                    supportFetchAPI: true
                }
            }
        ]);
    });

    it("serves files inside the app temp directory through net.fetch", async () => {
        const handler = await getHandler();
        const response = await handler(new Request(toAppTempFileURL(tempFile)));

        expect(response.status).toBe(200);
        expect(mocks.fetch).toHaveBeenCalledWith(pathToFileURL(tempFile).toString());
    });

    it("rejects files outside the app temp directory", async () => {
        const handler = await getHandler();
        const response = await handler(new Request(toAppTempFileURL(path.resolve("/virtual/outside.png"))));

        expect(response.status).toBe(403);
        expect(mocks.fetch).not.toHaveBeenCalled();
    });

    it("rejects a symlink that resolves outside the app temp directory", async () => {
        const handler = await getHandler();

        mocks.realpathSync.mockImplementation((filePath: string): string =>
            filePath === tempFile ? path.resolve("/virtual/outside.png") : filePath
        );

        const response = await handler(new Request(toAppTempFileURL(tempFile)));

        expect(response.status).toBe(403);
        expect(mocks.fetch).not.toHaveBeenCalled();
    });

    it("rejects malformed tokens and unexpected hosts", async () => {
        const handler = await getHandler();
        const malformed = await handler(new Request("qm-local://temp/$$$"));
        const wrongHost = await handler(new Request("qm-local://other/abc"));

        expect(malformed.status).toBe(403);
        expect(wrongHost.status).toBe(403);
        expect(mocks.fetch).not.toHaveBeenCalled();
    });

    it("returns 404 when the requested file no longer exists", async () => {
        const handler = await getHandler();

        mocks.realpathSync.mockImplementation(() => {
            throw new Error("missing");
        });

        const response = await handler(new Request(toAppTempFileURL(tempFile)));

        expect(response.status).toBe(404);
        expect(mocks.fetch).not.toHaveBeenCalled();
    });
});
