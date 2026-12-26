import React, { Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import { SupabaseAuthCallback } from '@qrdine/ui/SupabaseAuthCallback';

export default function CustomerAuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#6D0D02] text-[#FF943B]">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      }
    >
      <SupabaseAuthCallback defaultRedirect="/customer/orders" variant="customer" />
    </Suspense>
  );
}
