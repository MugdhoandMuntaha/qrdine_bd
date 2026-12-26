import { PortalLoginForm } from '@qrdine/ui/PortalLoginForm';

const DEMO_ACCOUNTS = [
  { label: 'Restaurant Owner', email: 'owner@dhakaspice.app', pass: 'Owner@123456' },
  { label: 'Manager', email: 'manager@dhakaspice.app', pass: 'Staff@123456' },
];

export default function AdminLoginPage() {
  return (
    <PortalLoginForm
      title="Restaurant Admin Sign In"
      subtitle="Access menu management, analytics, CRM, email campaigns, and team settings."
      accentLabel="Admin"
      portalMode="admin"
      initialTab="login"
      demoAccounts={process.env.NODE_ENV !== 'production' ? DEMO_ACCOUNTS : []}
      redirectTo="/"
    />
  );
}
