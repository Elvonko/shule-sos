export const ROLES = [
  "SUPER_ADMIN",
  "TENANT_ADMIN",
  "BURSAR",
  "TEACHER",
  "PARENT",
] as const;

export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: "Platform admin",
  TENANT_ADMIN: "School admin",
  BURSAR: "Bursar",
  TEACHER: "Teacher",
  PARENT: "Parent",
};

export type Permission =
  | "students:read"
  | "students:write"
  | "guardians:read"
  | "guardians:write"
  | "fees:read"
  | "fees:write"
  | "payments:write"
  | "audit:read"
  | "settings:read"
  | "settings:write"
  | "users:read"
  | "portal:read"
  | "portal:manage"
  | "messages:read"
  | "messages:write"
  | "messages:approve"
  | "attendance:read"
  | "attendance:write"
  | "capitation:read"
  | "capitation:write"
  | "timetable:read"
  | "timetable:write"
  | "blog:read"
  | "blog:write";

const PERMISSIONS: Record<Role, Permission[]> = {
  SUPER_ADMIN: [
    "students:read",
    "students:write",
    "guardians:read",
    "guardians:write",
    "fees:read",
    "fees:write",
    "payments:write",
    "audit:read",
    "settings:read",
    "settings:write",
    "users:read",
    "portal:read",
    "portal:manage",
    "messages:read",
    "messages:write",
    "messages:approve",
    "attendance:read",
    "attendance:write",
    "capitation:read",
    "capitation:write",
    "timetable:read",
    "timetable:write",
    "blog:read",
    "blog:write",
  ],
  TENANT_ADMIN: [
    "students:read",
    "students:write",
    "guardians:read",
    "guardians:write",
    "fees:read",
    "fees:write",
    "payments:write",
    "audit:read",
    "settings:read",
    "settings:write",
    "users:read",
    "portal:read",
    "portal:manage",
    "messages:read",
    "messages:write",
    "messages:approve",
    "attendance:read",
    "attendance:write",
    "capitation:read",
    "capitation:write",
    "timetable:read",
    "timetable:write",
  ],
  BURSAR: [
    "students:read",
    "students:write",
    "guardians:read",
    "guardians:write",
    "fees:read",
    "fees:write",
    "payments:write",
    "settings:read",
    "portal:manage",
    "messages:read",
    "messages:write",
    "attendance:read",
    "capitation:read",
    "capitation:write",
    "timetable:read",
  ],
  TEACHER: [
    "students:read",
    "guardians:read",
    "settings:read",
    "messages:read",
    "messages:write",
    "attendance:read",
    "attendance:write",
    "timetable:read",
  ],
  PARENT: ["portal:read"],
};

export function can(role: string, permission: Permission): boolean {
  return (PERMISSIONS[role as Role] ?? []).includes(permission);
}

export class ForbiddenError extends Error {
  constructor(message = "You do not have permission to do that.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export function assertCan(role: string, permission: Permission): void {
  if (!can(role, permission)) throw new ForbiddenError();
}

export function permissionsFor(role: string): Permission[] {
  return PERMISSIONS[role as Role] ?? [];
}
