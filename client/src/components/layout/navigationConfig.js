export const SIDEBAR_NAV_ITEMS = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    to: '/dashboard',
    icon: 'dashboard',
    permission: 'dashboard:read',
    exact: true,
  },
  {
    key: 'products',
    label: 'Products',
    to: '/products',
    icon: 'inventory_2',
    permission: 'products:read',
  },
  {
    key: 'categories',
    label: 'Categories',
    to: '/categories',
    icon: 'category',
    permission: 'categories:read',
  },
  {
    key: 'inventory',
    label: 'Inventory',
    to: '/inventory',
    icon: 'warehouse',
    permission: 'inventory:read',
  },
  {
    key: 'customers',
    label: 'Customers',
    to: '/customers',
    icon: 'groups',
    permission: 'customers:read',
  },
  {
    key: 'suppliers',
    label: 'Suppliers',
    to: '/suppliers',
    icon: 'local_shipping',
    permission: 'suppliers:read',
  },
  {
    key: 'sales',
    label: 'Sales',
    to: '/sales',
    icon: 'point_of_sale',
    permission: 'sales:read',
  },
  {
    key: 'purchases',
    label: 'Purchases',
    to: '/purchases',
    icon: 'shopping_cart',
    permission: 'purchases:read',
  },
  {
    key: 'employees',
    label: 'Employees',
    to: '/employees',
    icon: 'badge',
    permission: 'employees:read',
  },
  {
    key: 'departments',
    label: 'Departments',
    to: '/departments',
    icon: 'apartment',
    permission: 'departments:read',
  },
  {
    key: 'finance',
    label: 'Finance',
    to: '/finance',
    icon: 'account_balance',
    permission: 'finance:read',
  },
  {
    key: 'reports',
    label: 'Reports',
    to: '/reports',
    icon: 'bar_chart',
    permission: 'reports:read',
  },
  {
    key: 'users',
    label: 'User Management',
    to: '/users',
    icon: 'manage_accounts',
    permission: 'users:manage',
  },
  {
    key: 'roles',
    label: 'Roles & Permissions',
    to: '/roles',
    icon: 'shield_person',
    permission: 'roles:manage',
  },
  {
    key: 'settings',
    label: 'Settings',
    to: '/settings',
    icon: 'settings',
    permission: 'settings:manage',
  },
];

const SEGMENT_LABELS = {
  dashboard: 'Dashboard',
  products: 'Products',
  categories: 'Categories',
  inventory: 'Inventory',
  adjust: 'Stock Adjustment',
  'low-stock': 'Low Stock Alerts',
  customers: 'Customers',
  suppliers: 'Suppliers',
  sales: 'Sales',
  list: 'List',
  new: 'Create New',
  edit: 'Edit',
  invoice: 'Invoice Preview',
  purchases: 'Purchases',
  employees: 'Employees',
  departments: 'Departments',
  finance: 'Finance',
  expenses: 'Expense Tracking',
  ledger: 'General Ledger',
  reports: 'Reports & Analytics',
  users: 'User Management',
  roles: 'Roles & Permissions',
  settings: 'General Settings',
  billing: 'Billing & Subscription',
};

function formatSegmentFallback(segment) {
  if (/^\d+$/.test(segment)) {
    return `#${segment}`;
  }
  return segment
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function getBreadcrumbsForPath(pathname = '/dashboard') {
  const cleanPath = String(pathname || '/dashboard').split('?')[0];
  const segments = cleanPath.split('/').filter(Boolean);

  const crumbs = [{ label: 'BizFlow', to: '/dashboard' }];

  if (segments.length === 0 || (segments.length === 1 && segments[0] === 'dashboard')) {
    crumbs.push({ label: 'Dashboard', to: null });
    return crumbs;
  }

  let runningPath = '';
  segments.forEach((segment, index) => {
    runningPath += `/${segment}`;
    const isLast = index === segments.length - 1;
    const label = SEGMENT_LABELS[segment] || formatSegmentFallback(segment);
    crumbs.push({
      label,
      to: isLast ? null : runningPath,
    });
  });

  return crumbs;
}
