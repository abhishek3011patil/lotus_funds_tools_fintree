import { beforeEach, describe, expect, it } from "vitest";
import {
  createAuthenticatorSecret, decryptAuthenticatorSecret, encryptAuthenticatorSecret,
  matchAuthenticatorCode,
} from "../../src/services/superAdminMfa.service";

describe("Super Admin authenticator", () => {
  beforeEach(() => { process.env.SUPER_ADMIN_MFA_KEY = "a".repeat(64); });

  it("matches the RFC 6238 test vector as a six-digit code", () => {
    const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
    expect(matchAuthenticatorCode(secret, "287082", 59_000)).toBe(1);
    expect(matchAuthenticatorCode(secret, "287083", 59_000)).toBeNull();
  });

  it("encrypts the enrollment secret and can recover it only with the key", () => {
    const secret = createAuthenticatorSecret();
    const encrypted = encryptAuthenticatorSecret(secret);
    expect(encrypted).not.toContain(secret);
    expect(decryptAuthenticatorSecret(encrypted)).toBe(secret);
    process.env.SUPER_ADMIN_MFA_KEY = "b".repeat(64);
    expect(() => decryptAuthenticatorSecret(encrypted)).toThrow();
  });
});
