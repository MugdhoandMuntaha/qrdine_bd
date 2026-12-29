import { PortalLoginForm } from '@qrdine/ui/PortalLoginForm';

const DEMO_ACCOUNTS = [
  { label: 'Kitchen Staff (KDS)', email: 'kitchen@dhakaspice.app', pass: 'Staff@123456' },
  { label: 'Manager', email: 'manager@dhakaspice.app', pass: 'Staff@123456' },
];

export default function KitchenLoginPage() {
  return (
    <PortalLoginForm
      title="Kitchen Display Sign In"
      subtitle="Sign in with the KDS credentials configured by your restaurant admin."
      accentLabel="Kitchen"
      portalMode="kitchen"
      initialTab="login"
      demoAccounts={process.env.NODE_ENV !== 'production' ? DEMO_ACCOUNTS : []}
      redirectTo="/"
    />
  );
}
