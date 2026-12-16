import {
  ORG_ROLE_PERMISSIONS,
  STAFF_ROLE_PERMISSIONS,
  type OrgRole,
  type Permission,
  type StaffRole,
} from "@aarise/contracts";

export class AuthError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);
    this.name = "AuthError";
  }
}

export function getOrgRolePermissions(roleKey: string): readonly Permission[] {
  if (roleKey in ORG_ROLE_PERMISSIONS) {
    return ORG_ROLE_PERMISSIONS[roleKey as OrgRole];
  }
  return [];
}

export function hasOrgPermission(roleKey: string, permission: Permission): boolean {
  return getOrgRolePermissions(roleKey).includes(permission);
}

export function requireOrgPermission(
  membership: { roleKey: string; membershipStatus: string } | null | undefined,
  permission: Permission,
): void {
  if (!membership || membership.membershipStatus !== "active") {
    throw new AuthError("FORBIDDEN", "Active organization membership required", 403);
  }
  if (!hasOrgPermission(membership.roleKey, permission)) {
    throw new AuthError(
      "FORBIDDEN",
      `Missing required organization permission: ${permission}`,
      403,
    );
  }
}

export function getStaffPermissions(staffRoles: readonly string[]): Permission[] {
  const perms = new Set<Permission>();
  for (const role of staffRoles) {
    if (role in STAFF_ROLE_PERMISSIONS) {
      for (const p of STAFF_ROLE_PERMISSIONS[role as StaffRole]) {
        perms.add(p);
      }
    }
  }
  return Array.from(perms);
}

export function requireStaffPermission(
  staffRoles: readonly string[],
  permission: Permission,
  mfaVerified: boolean,
): void {
  if (!mfaVerified) {
    throw new AuthError(
      "MFA_REQUIRED",
      "Multi-factor authentication is required for staff actions",
      403,
    );
  }
  const perms = getStaffPermissions(staffRoles);
  if (!perms.includes(permission)) {
    throw new AuthError("FORBIDDEN", `Missing staff permission: ${permission}`, 403);
  }
}
