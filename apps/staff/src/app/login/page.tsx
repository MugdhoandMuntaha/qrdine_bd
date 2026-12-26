import { PortalLoginForm } from '@qrdine/ui/PortalLoginForm';

const DEMO_ACCOUNTS = [
  { label: 'Cashier (POS)', email: 'cashier@dhakaspice.app', pass: 'Staff@123456' },
  { label: 'Waiter', email: 'waiter@dhakaspice.app', pass: 'Staff@123456' },
  { label: 'Manager', email: 'manager@dhakaspice.app', pass: 'Staff@123456' },
];

export default function StaffLoginPage() {
  return (
    <PortalLoginForm
      title="Staff POS Sign In"
      subtitle="Access live front-of-house orders, cashier POS, tables, and cash closing."
      accentLabel="Staff"
      portalMode="staff"
      initialTab="login"
      demoAccounts={process.env.NODE_ENV !== 'production' ? DEMO_ACCOUNTS : []}
      redirectTo="/"
    />
  );
}
