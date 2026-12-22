export const APP_URLS = {
  api: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000',
  customer: process.env.NEXT_PUBLIC_CUSTOMER_URL || 'http://localhost:3001',
  admin: process.env.NEXT_PUBLIC_ADMIN_URL || 'http://localhost:3002',
  staff: process.env.NEXT_PUBLIC_STAFF_URL || 'http://localhost:3006',
  kitchen: process.env.NEXT_PUBLIC_KITCHEN_URL || 'http://localhost:3004',
  superAdmin: process.env.NEXT_PUBLIC_SUPER_ADMIN_URL || 'http://localhost:3005',
} as const;
