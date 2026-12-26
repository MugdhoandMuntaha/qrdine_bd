import { PortalLoginForm } from '@qrdine/ui/PortalLoginForm';

export default function StaffSignupPage() {
  return (
    <PortalLoginForm
      title="Staff POS Sign In"
      subtitle="Access live front-of-house orders, cashier POS, tables, and cash closing."
      accentLabel="Staff"
      portalMode="staff"
      initialTab="signup"
      demoAccounts={[]}
      redirectTo="/"
    />
  );
}
