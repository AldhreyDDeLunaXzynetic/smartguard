export const PROXY_USER_HEADER = "x-smartguard-proxy-user";

const HEADER_TTL_MS = 15_000;
const textEncoder = new TextEncoder();

export type VerifiedProxyUser = {
    id: string;
    email?: string;
    created_at: string;
    user_metadata: Record<string, unknown>;
};

type SignedEnvelope = {
    user: VerifiedProxyUser;
    exp: number;
};

let cachedKeySecret: string | null = null;
let cachedCryptoKeyPromise: Promise<CryptoKey | null> | null = null;

function getSecret(): string | null {
    const secret = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    return secret && secret.length > 0 ? secret : null;
}

async function getHmacKey(): Promise<CryptoKey | null> {
    const secret = getSecret();
    if (!secret || !globalThis.crypto?.subtle) {
        return null;
    }

    if (cachedKeySecret === secret && cachedCryptoKeyPromise) {
        return cachedCryptoKeyPromise;
    }

    cachedKeySecret = secret;
    cachedCryptoKeyPromise = globalThis.crypto.subtle.importKey(
        "raw",
        textEncoder.encode(secret),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign", "verify"],
    );

    return cachedCryptoKeyPromise;
}

function toBase64Url(bytes: Uint8Array): string {
    return Buffer.from(bytes)
        .toString("base64")
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/g, "");
}

function fromBase64Url(value: string): Uint8Array | null {
    try {
        const padded = value.replace(/-/g, "+").replace(/_/g, "/");
        const buf = Buffer.from(padded, "base64");
        return new Uint8Array(buf);
    } catch {
        return null;
    }
}

export async function signProxyUser(
    user: VerifiedProxyUser,
    nowMs = Date.now(),
): Promise<string | null> {
    const key = await getHmacKey();
    if (!key) {
        return null;
    }

    const envelope: SignedEnvelope = {
        user: {
            id: user.id,
            ...(typeof user.email === "string" ? { email: user.email } : {}),
            created_at: user.created_at,
            user_metadata: user.user_metadata ?? {},
        },
        exp: nowMs + HEADER_TTL_MS,
    };

    const payloadBytes = textEncoder.encode(JSON.stringify(envelope));
    const payloadPart = toBase64Url(payloadBytes);
    const sigBuffer = await globalThis.crypto.subtle.sign(
        "HMAC",
        key,
        textEncoder.encode(payloadPart),
    );
    const sigPart = toBase64Url(new Uint8Array(sigBuffer));
    return `${payloadPart}.${sigPart}`;
}

export async function verifyProxyUser(
    token: string | null | undefined,
    nowMs = Date.now(),
): Promise<VerifiedProxyUser | null> {
    if (!token) {
        return null;
    }

    const dotIndex = token.indexOf(".");
    if (dotIndex <= 0 || dotIndex === token.length - 1) {
        return null;
    }

    const key = await getHmacKey();
    if (!key) {
        return null;
    }

    const payloadPart = token.slice(0, dotIndex);
    const sigPart = token.slice(dotIndex + 1);
    const sigBytes = fromBase64Url(sigPart);
    const payloadBytes = fromBase64Url(payloadPart);

    if (!sigBytes || !payloadBytes || sigBytes.byteLength !== 32) {
        return null;
    }

    const signatureArrayBuffer = new ArrayBuffer(sigBytes.byteLength);
    new Uint8Array(signatureArrayBuffer).set(sigBytes);

    const valid = await globalThis.crypto.subtle.verify(
        "HMAC",
        key,
        signatureArrayBuffer,
        textEncoder.encode(payloadPart),
    );

    if (!valid) {
        return null;
    }

    try {
        const parsed = JSON.parse(
            Buffer.from(payloadBytes).toString("utf8"),
        ) as SignedEnvelope;

        if (
            !parsed ||
            typeof parsed.exp !== "number" ||
            parsed.exp < nowMs ||
            !parsed.user ||
            typeof parsed.user.id !== "string" ||
            parsed.user.id.length === 0
        ) {
            return null;
        }

        return {
            id: parsed.user.id,
            ...(typeof parsed.user.email === "string"
                ? { email: parsed.user.email }
                : {}),
            created_at:
                typeof parsed.user.created_at === "string"
                    ? parsed.user.created_at
                    : "",
            user_metadata:
                parsed.user.user_metadata &&
                typeof parsed.user.user_metadata === "object"
                    ? parsed.user.user_metadata
                    : {},
        };
    } catch {
        return null;
    }
}
