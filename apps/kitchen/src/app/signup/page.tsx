import { PortalLoginForm } from '@qrdine/ui/PortalLoginForm';

export default function KitchenSignupPage() {
  return (
    <PortalLoginForm
      title="Kitchen Display Sign In"
      subtitle="Access the live station queue, prep timers, and order readiness controls."
      accentLabel="Kitchen"
      portalMode="kitchen"
      initialTab="signup"
      demoAccounts={[]}
      redirectTo="/"
    />
  );
}
