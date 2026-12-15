// MFA is required unless the deployment explicitly opts out.
export const isSuperAdminMfaEnabled = () =>
  process.env.SUPER_ADMIN_MFA_ENABLED?.trim().toLowerCase() !== "false";
