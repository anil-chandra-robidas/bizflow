import {
  findCatalogAndCustomerCounts,
  findCompanyDashboardMeta,
  findIncomeAndExpenseTotals,
  findLowStockProducts,
  findMonthlyRevenueVsExpenses,
  findOverdueSalesAlerts,
  findRecentActivities,
  findRecentFinancialTransactions,
  findRecentOrders,
  findSalesByCategory,
  findSalesSummaryTotals,
  findSalesTrend,
  findTopSellingProducts,
  searchCompanyCustomers,
  searchCompanyProducts,
  searchCompanySales,
} from '../repositories/dashboard.repository.js';
import { AppError } from '../utils/AppError.js';
import { resolveDateRange } from '../utils/dateRange.js';

function toNumber(val) {
  return Number(Number(val || 0).toFixed(2));
}

function computePercentDelta(current, previous) {
  if (previous === null || previous === undefined || previous <= 0) {
    return null;
  }
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

export async function getDashboardSummary(companyId, queryParams = {}) {
  const rangeMeta = resolveDateRange(queryParams);
  const company = await findCompanyDashboardMeta(companyId);
  if (!company) {
    throw new AppError('Active company workspace not found.', 404);
  }

  const [
    financials,
    previousFinancials,
    salesSummary,
    previousSalesSummary,
    counts,
    lowStockProducts,
    topSellingProducts,
    recentOrders,
    recentTransactions,
  ] = await Promise.all([
    findIncomeAndExpenseTotals(companyId, rangeMeta.startDate, rangeMeta.endDate),
    rangeMeta.previousStartDate
      ? findIncomeAndExpenseTotals(
          companyId,
          rangeMeta.previousStartDate,
          rangeMeta.previousEndDate,
        )
      : Promise.resolve(null),
    findSalesSummaryTotals(companyId, rangeMeta.startDate, rangeMeta.endDate),
    rangeMeta.previousStartDate
      ? findSalesSummaryTotals(
          companyId,
          rangeMeta.previousStartDate,
          rangeMeta.previousEndDate,
        )
      : Promise.resolve(null),
    findCatalogAndCustomerCounts(companyId, rangeMeta.startDate, rangeMeta.endDate),
    findLowStockProducts(companyId, 5),
    findTopSellingProducts(companyId, rangeMeta.startDate, rangeMeta.endDate, 5),
    findRecentOrders(companyId, rangeMeta.startDate, rangeMeta.endDate, 5),
    findRecentFinancialTransactions(companyId, rangeMeta.startDate, rangeMeta.endDate, 8),
  ]);

  const totalRevenue = toNumber(financials.total_revenue);
  const totalExpenses = toNumber(financials.total_expenses);
  const netProfit = toNumber(totalRevenue - totalExpenses);

  const prevRevenue = previousFinancials ? toNumber(previousFinancials.total_revenue) : null;
  const prevExpenses = previousFinancials ? toNumber(previousFinancials.total_expenses) : null;
  const prevSalesCount = previousSalesSummary
    ? Number(previousSalesSummary.total_sales_count)
    : null;

  const profitMarginPct =
    totalRevenue > 0 ? Number(((netProfit / totalRevenue) * 100).toFixed(1)) : null;

  const dataLimitations = [];
  if (prevRevenue === 0 || prevRevenue === null) {
    dataLimitations.push(
      'Prior-period revenue comparison is unavailable because no received income records exist in the preceding period.',
    );
  }

  return {
    company: {
      id: Number(company.id),
      name: company.name,
      currencyCode: company.currency_code,
    },
    dateRange: {
      range: rangeMeta.range,
      startDate: rangeMeta.startDate,
      endDate: rangeMeta.endDate,
    },
    kpis: {
      totalRevenue,
      revenueEntryCount: Number(financials.revenue_entry_count),
      revenueChangePct: computePercentDelta(totalRevenue, prevRevenue),
      totalExpenses,
      expenseEntryCount: Number(financials.expense_entry_count),
      expensesChangePct: computePercentDelta(totalExpenses, prevExpenses),
      netProfit,
      profitMarginPct,
      totalSalesCount: Number(salesSummary.total_sales_count),
      totalSalesAmount: toNumber(salesSummary.total_sales_amount),
      salesCountChangePct: computePercentDelta(
        Number(salesSummary.total_sales_count),
        prevSalesCount,
      ),
      pendingReceivables: toNumber(salesSummary.pending_receivables),
      overdueSalesCount: Number(salesSummary.overdue_sales_count),
      totalProductsCount: Number(counts.total_products_count),
      lowStockCount: Number(counts.low_stock_count),
      outOfStockCount: Number(counts.out_of_stock_count),
      totalCustomersCount: Number(counts.total_customers_count),
      newCustomersCount: Number(counts.new_customers_count),
    },
    lowStockProducts: lowStockProducts.map((row) => ({
      id: Number(row.id),
      sku: row.sku,
      name: row.name,
      stockQuantity: Number(row.stock_quantity),
      minStockLevel: Number(row.min_stock_level),
      unit: row.unit,
      categoryName: row.category_name || 'Uncategorized',
      status: Number(row.stock_quantity) === 0 ? 'out_of_stock' : 'low_stock',
    })),
    topSellingProducts: topSellingProducts.map((row) => ({
      id: Number(row.id),
      sku: row.sku,
      name: row.name,
      unitsSold: Number(row.units_sold),
      totalRevenue: toNumber(row.total_revenue),
    })),
    recentOrders: recentOrders.map((row) => ({
      id: Number(row.id),
      invoiceNumber: row.invoice_number,
      saleDate: row.sale_date,
      customerId: Number(row.customer_id),
      customerName: row.customer_name,
      grandTotal: toNumber(row.grand_total),
      paidAmount: toNumber(row.paid_amount),
      paymentStatus: row.payment_status,
      orderStatus: row.order_status,
    })),
    recentTransactions: recentTransactions.map((row) => ({
      id: Number(row.id),
      transactionNumber: row.transaction_number,
      direction: row.direction,
      category: row.category,
      title: row.title,
      partyName: row.party_name || 'Internal',
      amount: toNumber(row.amount),
      transactionDate: row.transaction_date,
      paymentMethod: row.payment_method,
      status: row.status,
    })),
    dataLimitations,
  };
}

export async function getDashboardSalesAnalytics(companyId, queryParams = {}) {
  const rangeMeta = resolveDateRange(queryParams);
  const company = await findCompanyDashboardMeta(companyId);
  if (!company) {
    throw new AppError('Active company workspace not found.', 404);
  }

  const trendStart = rangeMeta.startDate || rangeMeta.chartStartDate;
  const trendEnd = rangeMeta.endDate || rangeMeta.chartEndDate;

  const [monthlyRows, salesTrendRows, categoryRows] = await Promise.all([
    findMonthlyRevenueVsExpenses(companyId, rangeMeta.chartStartDate, rangeMeta.chartEndDate),
    findSalesTrend(companyId, trendStart, trendEnd, rangeMeta.salesGranularity),
    findSalesByCategory(companyId, rangeMeta.startDate, rangeMeta.endDate),
  ]);

  const totalCategoryRevenue = categoryRows.reduce(
    (sum, row) => sum + Number(row.revenue || 0),
    0,
  );

  return {
    currencyCode: company.currency_code,
    dateRange: {
      range: rangeMeta.range,
      startDate: rangeMeta.startDate,
      endDate: rangeMeta.endDate,
      salesGranularity: rangeMeta.salesGranularity,
    },
    monthlyRevenueVsExpenses: monthlyRows.map((row) => {
      const revenue = toNumber(row.revenue);
      const expenses = toNumber(row.expenses);
      return {
        monthKey: row.month_key,
        label: row.label,
        fullLabel: row.full_label,
        revenue,
        expenses,
        netProfit: toNumber(revenue - expenses),
      };
    }),
    salesOverviewSeries: salesTrendRows.map((row) => ({
      dateKey: row.date_key,
      label: row.label,
      fullLabel: row.full_label,
      orderCount: Number(row.order_count),
      salesAmount: toNumber(row.sales_amount),
      paidAmount: toNumber(row.paid_amount),
    })),
    salesByCategory: categoryRows.map((row) => {
      const revenue = toNumber(row.revenue);
      const percentage =
        totalCategoryRevenue > 0 ? Number(((revenue / totalCategoryRevenue) * 100).toFixed(1)) : 0;
      return {
        categoryId: Number(row.category_id),
        categoryName: row.category_name,
        revenue,
        unitsSold: Number(row.units_sold),
        percentage,
      };
    }),
    totalCategoryRevenue: toNumber(totalCategoryRevenue),
  };
}

export async function getDashboardRecentActivities(companyId, { limit = 10 } = {}) {
  const rows = await findRecentActivities(companyId, limit);

  return {
    activities: rows.map((row) => ({
      id: Number(row.id),
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id !== null ? Number(row.entity_id) : null,
      description: row.description,
      actorId: row.actor_id !== null ? Number(row.actor_id) : null,
      actorName: row.actor_name || 'System',
      createdAt: row.created_at,
    })),
  };
}

export async function getDashboardNotifications(companyId, permissionSet = new Set()) {
  const company = await findCompanyDashboardMeta(companyId);
  if (!company) {
    throw new AppError('Active company workspace not found.', 404);
  }

  const prefs = company.notification_preferences || {};
  const includeLowStock = prefs.lowStockAlerts !== false;
  const includeOrderUpdates = prefs.orderUpdates !== false;

  const canReadInventory =
    permissionSet.has('dashboard:read') || permissionSet.has('inventory:read');
  const canReadSales = permissionSet.has('dashboard:read') || permissionSet.has('sales:read');

  const [lowStockRows, overdueSalesRows, activityRows] = await Promise.all([
    includeLowStock && canReadInventory ? findLowStockProducts(companyId, 5) : Promise.resolve([]),
    includeOrderUpdates && canReadSales ? findOverdueSalesAlerts(companyId, 5) : Promise.resolve([]),
    includeOrderUpdates ? findRecentActivities(companyId, 4) : Promise.resolve([]),
  ]);

  const notifications = [];

  for (const item of lowStockRows) {
    const isOut = Number(item.stock_quantity) === 0;
    notifications.push({
      id: `stock-${item.id}`,
      type: isOut ? 'danger' : 'warning',
      category: 'inventory',
      title: isOut ? `Out of stock: ${item.name}` : `Low stock: ${item.name}`,
      message: `${item.sku} has ${item.stock_quantity} ${item.unit} left (min ${item.min_stock_level}).`,
      href: '/inventory/low-stock',
      timestamp: null,
    });
  }

  for (const sale of overdueSalesRows) {
    const balance = toNumber(Number(sale.grand_total) - Number(sale.paid_amount));
    notifications.push({
      id: `overdue-${sale.id}`,
      type: 'danger',
      category: 'sales',
      title: `Overdue invoice ${sale.invoice_number}`,
      message: `${sale.customer_name} has ${company.currency_code} ${balance.toFixed(2)} balance due.`,
      href: `/sales/${sale.id}`,
      timestamp: sale.due_date,
    });
  }

  for (const act of activityRows) {
    notifications.push({
      id: `activity-${act.id}`,
      type: 'info',
      category: 'activity',
      title: act.action.replace('.', ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      message: act.description,
      href: '/dashboard',
      timestamp: act.created_at,
    });
  }

  return {
    unreadCount: lowStockRows.length + overdueSalesRows.length,
    notifications,
  };
}

export async function searchCompanyWorkspace(companyId, q, permissionSet = new Set()) {
  const term = String(q || '').trim();
  if (term.length < 2) {
    return {
      query: term,
      products: [],
      customers: [],
      sales: [],
    };
  }

  const canReadProducts = permissionSet.has('products:read');
  const canReadCustomers = permissionSet.has('customers:read');
  const canReadSales = permissionSet.has('sales:read');

  const [products, customers, sales] = await Promise.all([
    canReadProducts ? searchCompanyProducts(companyId, term, 5) : Promise.resolve([]),
    canReadCustomers ? searchCompanyCustomers(companyId, term, 5) : Promise.resolve([]),
    canReadSales ? searchCompanySales(companyId, term, 5) : Promise.resolve([]),
  ]);

  return {
    query: term,
    products: products.map((p) => ({
      id: Number(p.id),
      sku: p.sku,
      name: p.name,
      stockQuantity: Number(p.stock_quantity),
      sellingPrice: toNumber(p.selling_price),
      status: p.status,
      href: `/products/${p.id}`,
    })),
    customers: customers.map((c) => ({
      id: Number(c.id),
      name: c.name,
      email: c.email,
      contactPerson: c.contact_person,
      status: c.status,
      href: `/customers/${c.id}`,
    })),
    sales: sales.map((s) => ({
      id: Number(s.id),
      invoiceNumber: s.invoice_number,
      customerName: s.customer_name,
      grandTotal: toNumber(s.grand_total),
      paymentStatus: s.payment_status,
      saleDate: s.sale_date,
      href: `/sales/${s.id}`,
    })),
  };
}
