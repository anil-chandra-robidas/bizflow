import {
  EXPORT_ROW_LIMIT,
  findCustomersReport,
  findFinanceReport,
  findInventoryReport,
  findReportCategories,
  findReportCompany,
  findReportsOverview,
  findSalesReport,
  findPurchasesReport,
} from '../repositories/reports.repository.js';
import { AppError } from '../utils/AppError.js';
import { resolveDateRange } from '../utils/dateRange.js';

function money(value) {
  return Number(Number(value || 0).toFixed(2));
}

function integer(value) {
  return Number(value || 0);
}

function resolveFilters(params = {}, { exportMode = false } = {}) {
  const resolved = resolveDateRange({
    range: params.range || '30d',
    startDate: params.startDate,
    endDate: params.endDate,
  });
  const limit = exportMode ? EXPORT_ROW_LIMIT : Number(params.limit || 20);
  return {
    ...params,
    ...resolved,
    page: exportMode ? 1 : Number(params.page || 1),
    limit,
    trendStartDate: resolved.startDate || resolved.chartStartDate,
    trendEndDate: resolved.endDate || resolved.chartEndDate,
    granularity: resolved.salesGranularity === 'day' ? 'day' : 'month',
  };
}

function pagination(total, filters) {
  return {
    page: filters.page,
    limit: filters.limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / filters.limit)),
  };
}

function selectedFilters(filters) {
  const keys = [
    'range', 'startDate', 'endDate', 'search', 'customer', 'supplier', 'product',
    'category', 'categoryId', 'productId', 'movementType', 'orderStatus',
    'purchaseStatus', 'paymentStatus', 'entryStatus', 'paymentMethod',
  ];
  return Object.fromEntries(
    keys
      .filter((key) => filters[key] !== undefined && filters[key] !== null && filters[key] !== '')
      .map((key) => [key, filters[key]]),
  );
}

async function reportContext(companyId, filters) {
  const company = await findReportCompany(companyId);
  if (!company) throw new AppError('Active company workspace not found.', 404);
  return {
    company: {
      id: integer(company.id),
      name: company.name,
      logoUrl: company.logo_url,
      currencyCode: company.currency_code,
    },
    dateRange: {
      range: filters.range,
      startDate: filters.startDate,
      endDate: filters.endDate,
    },
    filters: selectedFilters(filters),
    generatedAt: new Date().toISOString(),
  };
}

function normalizeSalesRow(row) {
  return {
    id: integer(row.id),
    invoiceNumber: row.invoice_number,
    saleDate: row.sale_date,
    customerId: integer(row.customer_id),
    customerName: row.customer_name,
    grossSales: money(row.grand_total),
    recordedPaidAmount: money(row.paid_amount),
    currentOutstanding: money(row.current_outstanding),
    paymentStatus: row.payment_status,
    orderStatus: row.order_status,
  };
}

function normalizePurchaseRow(row) {
  return {
    id: integer(row.id),
    poNumber: row.po_number,
    orderDate: row.order_date,
    supplierId: integer(row.supplier_id),
    supplierName: row.supplier_name,
    purchaseAmount: money(row.grand_total),
    currentPaidAmount: money(row.paid_amount),
    currentOutstanding: money(row.current_outstanding),
    paymentStatus: row.payment_status,
    purchaseStatus: row.purchase_status,
  };
}

export async function getReportsOverview(companyId, params = {}) {
  const filters = resolveFilters(params);
  const [context, result] = await Promise.all([
    reportContext(companyId, filters),
    findReportsOverview(companyId, filters),
  ]);
  return {
    ...context,
    summary: {
      salesOrderCount: integer(result.sales_order_count),
      grossSales: money(result.gross_sales),
      purchaseOrderCount: integer(result.purchase_order_count),
      purchaseAmount: money(result.purchase_amount),
      currentInventoryQuantity: integer(result.current_inventory_quantity),
      lowStockProductCount: integer(result.low_stock_product_count),
      receivedIncome: money(result.received_income),
      paidExpenses: money(result.paid_expenses),
    },
  };
}

export async function getSalesReport(companyId, params = {}, { exportMode = false } = {}) {
  const filters = resolveFilters(params, { exportMode });
  const [context, result] = await Promise.all([
    reportContext(companyId, filters),
    findSalesReport(companyId, filters),
  ]);
  const total = result.total;
  return {
    ...context,
    summary: {
      orderCount: integer(result.summary.order_count),
      cancelledOrderCount: integer(result.summary.cancelled_order_count),
      grossSales: money(result.summary.gross_sales),
      receivedPayments: money(result.summary.received_payments),
      refunds: money(result.summary.refunds),
      currentOutstanding: money(result.summary.current_outstanding),
    },
    trend: result.trend.map((row) => ({
      period: row.period,
      grossSales: money(row.gross_sales),
      receivedPayments: money(row.received_payments),
    })),
    customers: result.customers.map((row) => ({
      customerId: integer(row.customer_id),
      customerName: row.customer_name,
      orderCount: integer(row.order_count),
      grossSales: money(row.gross_sales),
    })),
    products: result.products.map((row) => ({
      productId: integer(row.product_id),
      productName: row.product_name,
      sku: row.sku,
      unitsSold: integer(row.units_sold),
      grossSales: money(row.gross_sales),
    })),
    rows: result.rows.map(normalizeSalesRow),
    pagination: pagination(total, filters),
    export: exportMode
      ? { truncated: total > EXPORT_ROW_LIMIT, rowLimit: EXPORT_ROW_LIMIT }
      : undefined,
  };
}

export async function getPurchasesReport(companyId, params = {}, { exportMode = false } = {}) {
  const filters = resolveFilters(params, { exportMode });
  const [context, result] = await Promise.all([
    reportContext(companyId, filters),
    findPurchasesReport(companyId, filters),
  ]);
  const total = result.total;
  return {
    ...context,
    summary: {
      orderCount: integer(result.summary.order_count),
      cancelledOrderCount: integer(result.summary.cancelled_order_count),
      purchaseAmount: money(result.summary.purchase_amount),
      currentPaidAmount: money(result.summary.current_paid_amount),
      currentOutstanding: money(result.summary.current_outstanding),
    },
    trend: result.trend.map((row) => ({
      period: row.period,
      orderCount: integer(row.order_count),
      purchaseAmount: money(row.purchase_amount),
    })),
    suppliers: result.suppliers.map((row) => ({
      supplierId: integer(row.supplier_id),
      supplierName: row.supplier_name,
      orderCount: integer(row.order_count),
      purchaseAmount: money(row.purchase_amount),
    })),
    products: result.products.map((row) => ({
      productId: integer(row.product_id),
      productName: row.product_name,
      sku: row.sku,
      unitsOrdered: integer(row.units_ordered),
      purchaseAmount: money(row.purchase_amount),
    })),
    rows: result.rows.map(normalizePurchaseRow),
    pagination: pagination(total, filters),
    export: exportMode
      ? { truncated: total > EXPORT_ROW_LIMIT, rowLimit: EXPORT_ROW_LIMIT }
      : undefined,
  };
}

export async function getInventoryReport(companyId, params = {}, { exportMode = false } = {}) {
  const filters = resolveFilters(params, { exportMode });
  const [context, result] = await Promise.all([
    reportContext(companyId, filters),
    findInventoryReport(companyId, filters),
  ]);
  const total = result.total;
  return {
    ...context,
    summary: {
      productCount: integer(result.summary.product_count),
      currentQuantity: integer(result.summary.current_quantity),
      lowStockCount: integer(result.summary.low_stock_count),
      outOfStockCount: integer(result.summary.out_of_stock_count),
      stockInQuantity: integer(result.summary.stock_in_quantity),
      stockOutQuantity: integer(result.summary.stock_out_quantity),
      adjustmentCount: integer(result.summary.adjustment_count),
    },
    lowStock: result.lowStock.map((row) => ({
      id: integer(row.id),
      sku: row.sku,
      name: row.name,
      stockQuantity: integer(row.stock_quantity),
      minStockLevel: integer(row.min_stock_level),
      unit: row.unit,
      categoryName: row.category_name,
    })),
    outOfStock: result.outOfStock.map((row) => ({
      id: integer(row.id),
      sku: row.sku,
      name: row.name,
      stockQuantity: integer(row.stock_quantity),
      minStockLevel: integer(row.min_stock_level),
      unit: row.unit,
      categoryName: row.category_name,
    })),
    rows: result.rows.map((row) => ({
      id: integer(row.id),
      productId: integer(row.product_id),
      productName: row.product_name,
      sku: row.sku,
      categoryName: row.category_name,
      movementType: row.transaction_type,
      quantityChange: integer(row.quantity_change),
      quantityBefore: integer(row.quantity_before),
      quantityAfter: integer(row.quantity_after),
      referenceType: row.reference_type,
      referenceId: row.reference_id === null ? null : integer(row.reference_id),
      referenceCode: row.reference_code,
      createdAt: row.created_at,
    })),
    trend: result.trend.map((row) => ({
      period: row.period,
      stockInQuantity: integer(row.stock_in_quantity),
      stockOutQuantity: integer(row.stock_out_quantity),
    })),
    pagination: pagination(total, filters),
    export: exportMode
      ? { truncated: total > EXPORT_ROW_LIMIT, rowLimit: EXPORT_ROW_LIMIT }
      : undefined,
  };
}

export async function getCustomersReport(companyId, params = {}, { exportMode = false } = {}) {
  const filters = resolveFilters(params, { exportMode });
  const [context, result] = await Promise.all([
    reportContext(companyId, filters),
    findCustomersReport(companyId, filters),
  ]);
  const total = result.total;
  return {
    ...context,
    summary: {
      customerCount: integer(result.summary.customer_count),
      totalOrders: integer(result.summary.total_orders),
      grossSales: money(result.summary.gross_sales),
      receivedPayments: money(result.summary.received_payments),
      currentOutstanding: money(result.summary.current_outstanding),
    },
    topCustomers: result.topCustomers.map((row) => ({
      customerId: integer(row.customer_id),
      customerName: row.customer_name,
      totalOrders: integer(row.total_orders),
      grossSales: money(row.gross_sales),
    })),
    rows: result.rows.map((row) => ({
      id: integer(row.id),
      name: row.name,
      email: row.email,
      phone: row.phone,
      status: row.status,
      totalOrders: integer(row.total_orders),
      grossSales: money(row.gross_sales),
      receivedPayments: money(row.received_payments),
      currentOutstanding: money(row.current_outstanding),
      lastPurchaseDate: row.last_purchase_date,
    })),
    pagination: pagination(total, filters),
    export: exportMode
      ? { truncated: total > EXPORT_ROW_LIMIT, rowLimit: EXPORT_ROW_LIMIT }
      : undefined,
  };
}

export async function getFinanceReport(companyId, params = {}, { exportMode = false } = {}) {
  const filters = resolveFilters(params, { exportMode });
  const [context, result] = await Promise.all([
    reportContext(companyId, filters),
    findFinanceReport(companyId, filters),
  ]);
  const summary = {
    receivedIncome: money(result.summary.received_income),
    pendingIncome: money(result.summary.pending_income),
    paidExpenses: money(result.summary.paid_expenses),
    pendingExpenses: money(result.summary.pending_expenses),
    recordedNetMovement: money(result.summary.received_income) - money(result.summary.paid_expenses),
  };
  const monthlyByPeriod = new Map();
  for (const row of result.monthly) {
    const item = monthlyByPeriod.get(row.period) || {
      period: row.period,
      receivedIncome: 0,
      pendingIncome: 0,
      paidExpenses: 0,
      pendingExpenses: 0,
    };
    if (row.entry_type === 'income') {
      item.receivedIncome = money(row.received);
      item.pendingIncome = money(row.pending);
    } else {
      item.paidExpenses = money(row.received);
      item.pendingExpenses = money(row.pending);
    }
    monthlyByPeriod.set(row.period, item);
  }
  const total = result.total;
  return {
    ...context,
    summary,
    categories: result.categories.map((row) => ({
      category: row.category,
      entryType: row.entry_type,
      status: row.status,
      total: money(row.total),
    })),
    monthly: [...monthlyByPeriod.values()]
      .sort((a, b) => String(a.period).localeCompare(String(b.period)))
      .map((row) => ({
        ...row,
        recordedNetMovement: row.receivedIncome - row.paidExpenses,
      })),
    paymentMethods: result.paymentMethods.map((row) => ({
      paymentMethod: row.payment_method,
      entryType: row.entry_type,
      status: row.status,
      total: money(row.total),
    })),
    rows: result.rows.map((row) => ({
      id: integer(row.id),
      entryType: row.entry_type,
      entryNumber: row.entry_number,
      category: row.category,
      title: row.title,
      partyName: row.party_name,
      amount: money(row.amount),
      entryDate: row.entry_date,
      paymentMethod: row.payment_method,
      status: row.status,
      sourceType: row.source_type,
    })),
    pagination: pagination(total, filters),
    export: exportMode
      ? { truncated: total > EXPORT_ROW_LIMIT, rowLimit: EXPORT_ROW_LIMIT }
      : undefined,
  };
}

export async function getReportFilterOptions(companyId) {
  const [context, categories] = await Promise.all([
    reportContext(companyId, resolveFilters({ range: '30d' })),
    findReportCategories(companyId),
  ]);
  return {
    company: context.company,
    generatedAt: context.generatedAt,
    categories: categories.map((row) => ({ id: integer(row.id), name: row.name })),
  };
}

