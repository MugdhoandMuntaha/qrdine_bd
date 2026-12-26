import { PortalLoginForm } from '@qrdine/ui/PortalLoginForm';

export default function AdminSignupPage() {
  return (
    <PortalLoginForm
      title="Restaurant Admin Sign In"
      subtitle="Access menu management, analytics, CRM, email campaigns, and team settings."
      accentLabel="Admin"
      portalMode="admin"
      initialTab="signup"
      demoAccounts={[]}
      redirectTo="/"
    />
  );
}
