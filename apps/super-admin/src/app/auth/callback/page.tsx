import React, { Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import { SupabaseAuthCallback } from '@qrdine/ui/SupabaseAuthCallback';

export default function SuperAdminAuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[var(--bg-grouped)]">
          <Loader2 className="h-7 w-7 animate-spin text-[var(--accent-text)]" />
        </div>
      }
    >
      <SupabaseAuthCallback defaultRedirect="/" variant="portal" />
    </Suspense>
  );
}
