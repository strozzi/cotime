import { AsyncLocalStorage } from "node:async_hooks";
import { Injectable, UnauthorizedException } from "@nestjs/common";

export const ROLES = ["EMPLOYEE", "MANAGER", "ADMIN"] as const;
export type UserRole = (typeof ROLES)[number];

export interface AuthUser {
  sub: string;
  practiceId: string;
  role: UserRole;
  email?: string;
}

@Injectable()
export class TenantContextService {
  private readonly storage = new AsyncLocalStorage<AuthUser>();

  run<T>(user: AuthUser, fn: () => T): T {
    return this.storage.run(user, fn);
  }

  enterWith(user: AuthUser): void {
    this.storage.enterWith(user);
  }

  getUser(): AuthUser | undefined {
    return this.storage.getStore();
  }

  requireUser(): AuthUser {
    const user = this.storage.getStore();
    if (!user) {
      throw new UnauthorizedException("Missing authenticated tenant context");
    }
    return user;
  }

  requirePracticeId(): string {
    return this.requireUser().practiceId;
  }
}
