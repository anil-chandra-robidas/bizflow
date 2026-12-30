const FILTER_KEYS = [
  'search', 'customer', 'supplier', 'product', 'category', 'categoryId',
  'movementType', 'paymentStatus', 'orderStatus', 'purchaseStatus',
  'entryStatus', 'paymentMethod',
];

export function buildReportQuery(filters) {
  const query = { range: filters.range, page: filters.page, limit: filters.limit };
  if (filters.range === 'custom') {
    query.startDate = filters.startDate;
    query.endDate = filters.endDate;
  }
  for (const key of FILTER_KEYS) {
    if (filters[key]) query[key] = filters[key];
  }
  return query;
}

export function getReportChartModel(type, data) {
  if (type === 'sales') {
    return {
      title: 'Sales and receipts trend',
      data: data.trend || [],
      currency: true,
      lines: [
        { key: 'grossSales', name: 'Gross sales', color: '#4F46E5' },
        { key: 'receivedPayments', name: 'Received payments', color: '#16A34A' },
      ],
    };
  }
  if (type === 'purchases') {
    return {
      title: 'Purchase trend',
      data: data.trend || [],
      currency: true,
      bars: [{ key: 'purchaseAmount', name: 'Purchase amount', color: '#4F46E5' }],
    };
  }
  if (type === 'inventory') {
    return {
      title: 'Stock movement trend',
      data: data.trend || [],
      currency: false,
      lines: [
        { key: 'stockInQuantity', name: 'Stock in', color: '#16A34A' },
        { key: 'stockOutQuantity', name: 'Stock out', color: '#DC2626' },
      ],
    };
  }
  if (type === 'customers') {
    return {
      title: 'Top customers by gross sales',
      data: (data.topCustomers || []).map((row) => ({ ...row, label: row.customerName })),
      currency: true,
      bars: [{ key: 'grossSales', name: 'Gross sales', color: '#4F46E5' }],
    };
  }
  return {
    title: 'Monthly recorded activity',
    data: data.monthly || [],
    currency: true,
    bars: [
      { key: 'receivedIncome', name: 'Received income', color: '#16A34A' },
      { key: 'pendingIncome', name: 'Pending income', color: '#86EFAC' },
      { key: 'paidExpenses', name: 'Paid expenses', color: '#DC2626' },
      { key: 'pendingExpenses', name: 'Pending expenses', color: '#FCA5A5' },
    ],
  };
}
