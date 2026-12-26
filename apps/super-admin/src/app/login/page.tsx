import { PortalLoginForm } from '@qrdine/ui/PortalLoginForm';

const DEMO_ACCOUNTS = [
  { label: 'Super Admin', email: 'admin@qrdine.app', pass: 'Admin@123456' },
];

export default function SuperAdminLoginPage() {
  return (
    <PortalLoginForm
      title="Super Admin Console Sign In"
      subtitle="Manage tenants, plans, billing, platform analytics, security, and configuration."
      accentLabel="Super Admin"
      portalMode="super_admin"
      initialTab="login"
      demoAccounts={process.env.NODE_ENV !== 'production' ? DEMO_ACCOUNTS : []}
      redirectTo="/"
    />
  );
}
