import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "crypto";

const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

const encryptionKey = () => {
  const value = process.env.SUPER_ADMIN_MFA_KEY || "";
  if (!/^[0-9a-f]{64}$/i.test(value)) throw new Error("SUPER_ADMIN_MFA_KEY must be 32 bytes of hex");
  return Buffer.from(value, "hex");
};

const toBase32 = (bytes: Buffer) => {
  let bits = 0;
  let number = 0;
  let result = "";
  for (const byte of bytes) {
    number = (number << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      result += alphabet[(number >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) result += alphabet[(number << (5 - bits)) & 31];
  return result;
};

const fromBase32 = (value: string) => {
  let bits = 0;
  let number = 0;
  const bytes: number[] = [];
  for (const character of value.toUpperCase().replace(/=+$/, "")) {
    const digit = alphabet.indexOf(character);
    if (digit < 0) throw new Error("Invalid authenticator secret");
    number = (number << 5) | digit;
    bits += 5;
    if (bits >= 8) {
      bytes.push((number >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
};

export const createAuthenticatorSecret = () => toBase32(randomBytes(20));

export const encryptAuthenticatorSecret = (secret: string) => {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString("base64")).join(".");
};

export const decryptAuthenticatorSecret = (value: string) => {
  const [ivText, tagText, encryptedText] = value.split(".");
  if (!ivText || !tagText || !encryptedText) throw new Error("Invalid authenticator record");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivText, "base64"));
  decipher.setAuthTag(Buffer.from(tagText, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(encryptedText, "base64")), decipher.final()]).toString("utf8");
};

const totpAt = (secret: string, counter: number) => {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", fromBase32(secret)).update(message).digest();
  const offset = digest[digest.length - 1] & 15;
  const value = (digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(value).padStart(6, "0");
};

export const matchAuthenticatorCode = (secret: string, code: string, now = Date.now()) => {
  if (!/^\d{6}$/.test(code)) return null;
  const current = Math.floor(now / 30_000);
  for (const counter of [current - 1, current, current + 1]) {
    const expected = Buffer.from(totpAt(secret, counter));
    if (timingSafeEqual(expected, Buffer.from(code))) return counter;
  }
  return null;
};

export const authenticatorUri = (username: string, secret: string) =>
  "otpauth://totp/" + encodeURIComponent("Tarkashh:" + username) +
  "?secret=" + secret + "&issuer=" + encodeURIComponent("Tarkashh") +
  "&algorithm=SHA1&digits=6&period=30";
