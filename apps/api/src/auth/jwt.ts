import { createHmac, timingSafeEqual } from "node:crypto";
import { UnauthorizedException } from "@nestjs/common";
import { ROLES, type AuthUser, type UserRole } from "../context/tenant-context.service";

interface JwtClaims extends AuthUser {
  iat: number;
  exp: number;
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

function base64UrlDecodeJson(segment: string): unknown {
  const raw = Buffer.from(segment, "base64url").toString("utf8");
  return JSON.parse(raw) as unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isUserRole(value: unknown): value is UserRole {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function signJwt(payload: AuthUser, secret: string, expiresInSeconds = 900): string {
  const now = Math.floor(Date.now() / 1000);
  const claims: JwtClaims = {
    sub: payload.sub,
    practiceId: payload.practiceId,
    role: payload.role,
    ...(payload.email !== undefined ? { email: payload.email } : {}),
    iat: now,
    exp: now + expiresInSeconds,
  };
  const headerSegment = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payloadSegment = base64UrlEncode(JSON.stringify(claims));
  const signingInput = `${headerSegment}.${payloadSegment}`;
  const signature = createHmac("sha256", secret).update(signingInput).digest("base64url");
  return `${signingInput}.${signature}`;
}

export function verifyJwt(token: string, secret: string): AuthUser {
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new UnauthorizedException("Malformed JWT");
  }
  const [headerSegment, payloadSegment, signatureSegment] = parts;
  if (!headerSegment || !payloadSegment || !signatureSegment) {
    throw new UnauthorizedException("Malformed JWT");
  }

  let header: unknown;
  try {
    header = base64UrlDecodeJson(headerSegment);
  } catch {
    throw new UnauthorizedException("Invalid JWT header");
  }
  if (!isRecord(header) || header["alg"] !== "HS256") {
    throw new UnauthorizedException("Unsupported JWT algorithm");
  }

  const signingInput = `${headerSegment}.${payloadSegment}`;
  const expectedSig = createHmac("sha256", secret).update(signingInput).digest();
  let actualSig: Buffer;
  try {
    actualSig = Buffer.from(signatureSegment, "base64url");
  } catch {
    throw new UnauthorizedException("Invalid JWT signature");
  }
  if (expectedSig.length !== actualSig.length || !timingSafeEqual(expectedSig, actualSig)) {
    throw new UnauthorizedException("Invalid JWT signature");
  }

  let claims: unknown;
  try {
    claims = base64UrlDecodeJson(payloadSegment);
  } catch {
    throw new UnauthorizedException("Invalid JWT payload");
  }
  if (!isRecord(claims)) {
    throw new UnauthorizedException("Invalid JWT payload");
  }

  const exp = claims["exp"];
  const now = Math.floor(Date.now() / 1000);
  if (typeof exp !== "number" || !Number.isFinite(exp) || now >= exp) {
    throw new UnauthorizedException("JWT has expired");
  }

  const sub = claims["sub"];
  const practiceId = claims["practiceId"];
  const role = claims["role"];
  const email = claims["email"];

  if (typeof sub !== "string" || sub.trim().length === 0) {
    throw new UnauthorizedException("JWT missing subject");
  }
  if (typeof practiceId !== "string" || practiceId.trim().length === 0) {
    throw new UnauthorizedException("JWT missing practiceId");
  }
  if (!isUserRole(role)) {
    throw new UnauthorizedException("JWT has invalid role");
  }
  if (email !== undefined && typeof email !== "string") {
    throw new UnauthorizedException("JWT has invalid email");
  }

  return {
    sub,
    practiceId,
    role,
    ...(email !== undefined ? { email } : {}),
  };
}
