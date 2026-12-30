export const REQUIRED_TABLES = [
  'companies',
  'roles',
  'permissions',
  'role_permissions',
  'users',
  'company_memberships',
  'categories',
  'products',
  'customers',
  'suppliers',
  'departments',
  'employees',
  'sales',
  'sale_items',
  'purchases',
  'purchase_items',
  'inventory_transactions',
  'payments',
  'expenses',
  'income',
  'activity_logs',
];

export function formatPgError(error) {
  const details = [];
  if (error.code) details.push(`code=${error.code}`);
  if (error.position) details.push(`position=${error.position}`);
  if (error.detail) details.push(`detail=${error.detail}`);
  if (error.hint) details.push(`hint=${error.hint}`);
  return details.length > 0
    ? `${error.message} (${details.join(', ')})`
    : error.message;
}
