import { PortalLoginForm } from '@qrdine/ui/PortalLoginForm';

export default function SuperAdminSignupPage() {
  return (
    <PortalLoginForm
      title="Super Admin Console Sign In"
      subtitle="Manage tenants, plans, billing, platform analytics, security, and configuration."
      accentLabel="Super Admin"
      portalMode="super_admin"
      initialTab="signup"
      demoAccounts={[]}
      redirectTo="/"
    />
  );
}
