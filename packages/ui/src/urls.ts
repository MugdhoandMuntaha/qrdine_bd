const VERCEL_DEFAULT_URLS = {
  api: 'https://qrdine-api.vercel.app',
  customer: 'https://qrdine-customer-sigma.vercel.app',
  admin: 'https://qrdine-admin.vercel.app',
  staff: 'https://qrdine-staff.vercel.app',
  kitchen: 'https://qrdine-kitchen.vercel.app',
  superAdmin: 'https://qrdine-super-admin.vercel.app',
};

function isVercelProductionHost(): boolean {
  if (typeof window === 'undefined' || !window.location?.hostname) return false;
  return !window.location.port && window.location.hostname.toLowerCase().endsWith('.vercel.app');
}

function resolveServiceUrl(
  envUrl: string | undefined,
  port: number,
  vercelFallback: string
): string {
  if (envUrl && envUrl.trim().length > 0) {
    return envUrl.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location?.hostname) {
    if (isVercelProductionHost()) {
      return vercelFallback;
    }
    const proto = window.location.protocol === 'https:' ? 'https:' : 'http:';
    return `${proto}//${window.location.hostname}:${port}`;
  }
  return `http://localhost:${port}`;
}

function resolveCustomerQrOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_CUSTOMER_URL;
  if (configured && configured.trim().length > 0) {
    return configured.trim().replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location?.hostname) {
    if (isVercelProductionHost()) {
      return VERCEL_DEFAULT_URLS.customer;
    }
    const host = window.location.hostname.toLowerCase();
    const isLoopback = host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
    if (!isLoopback) {
      if (!window.location.port) {
        return window.location.origin.replace(/\/+$/, '');
      }
      const proto = window.location.protocol === 'https:' ? 'https:' : 'http:';
      return `${proto}//${window.location.hostname}:3001`;
    }
  }
  const lanUrl = process.env.NEXT_PUBLIC_LAN_CUSTOMER_URL;
  if (lanUrl && lanUrl.trim().length > 0) {
    return lanUrl.trim().replace(/\/+$/, '');
  }
  return 'http://localhost:3001';
}

export const APP_URLS = {
  get api(): string {
    return resolveServiceUrl(process.env.NEXT_PUBLIC_API_URL, 3000, VERCEL_DEFAULT_URLS.api);
  },
  get customer(): string {
    return resolveServiceUrl(
      process.env.NEXT_PUBLIC_CUSTOMER_URL,
      3001,
      VERCEL_DEFAULT_URLS.customer
    );
  },
  get customerQrOrigin(): string {
    return resolveCustomerQrOrigin();
  },
  get admin(): string {
    return resolveServiceUrl(process.env.NEXT_PUBLIC_ADMIN_URL, 3002, VERCEL_DEFAULT_URLS.admin);
  },
  get staff(): string {
    return resolveServiceUrl(process.env.NEXT_PUBLIC_STAFF_URL, 3003, VERCEL_DEFAULT_URLS.staff);
  },
  get kitchen(): string {
    return resolveServiceUrl(
      process.env.NEXT_PUBLIC_KITCHEN_URL,
      3004,
      VERCEL_DEFAULT_URLS.kitchen
    );
  },
  get superAdmin(): string {
    return resolveServiceUrl(
      process.env.NEXT_PUBLIC_SUPER_ADMIN_URL,
      3005,
      VERCEL_DEFAULT_URLS.superAdmin
    );
  },
};
