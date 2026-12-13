import { Injectable } from "@nestjs/common";

export interface AppConfig {
  databaseUrl: string;
  databaseUrlUnpooled?: string;
  jwtSecret: string;
  port: number;
  tz: "UTC";
}

const TEST_DEFAULT_JWT_SECRET = "dev-test-jwt-secret-key";

export function validateEnv(env: Record<string, string | undefined>): AppConfig {
  const databaseUrl = env["DATABASE_URL"]?.trim();
  if (
    !databaseUrl ||
    (!databaseUrl.startsWith("postgres://") && !databaseUrl.startsWith("postgresql://"))
  ) {
    throw new Error(
      "Invalid environment: DATABASE_URL must start with postgres:// or postgresql://",
    );
  }

  const databaseUrlUnpooled = env["DATABASE_URL_UNPOOLED"]?.trim();

  let jwtSecret = env["JWT_SECRET"]?.trim();
  if (!jwtSecret && env["NODE_ENV"] === "test") {
    jwtSecret = TEST_DEFAULT_JWT_SECRET;
  }
  if (!jwtSecret || jwtSecret.length < 16) {
    throw new Error("Invalid environment: JWT_SECRET must be at least 16 characters");
  }

  const rawPort = env["PORT"]?.trim();
  const port = rawPort ? Number(rawPort) : 3000;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Invalid environment: PORT must be an integer between 1 and 65535");
  }

  const tz = env["TZ"]?.trim() ?? "UTC";
  if (tz !== "UTC") {
    throw new Error('Invalid environment: TZ must be "UTC"');
  }

  return {
    databaseUrl,
    ...(databaseUrlUnpooled ? { databaseUrlUnpooled } : {}),
    jwtSecret,
    port,
    tz: "UTC",
  };
}

@Injectable()
export class ConfigService {
  readonly config: AppConfig;

  constructor() {
    this.config = validateEnv(process.env);
  }

  get databaseUrl(): string {
    return this.config.databaseUrl;
  }

  get databaseUrlUnpooled(): string | undefined {
    return this.config.databaseUrlUnpooled;
  }

  get jwtSecret(): string {
    return this.config.jwtSecret;
  }

  get port(): number {
    return this.config.port;
  }

  get tz(): "UTC" {
    return this.config.tz;
  }
}
