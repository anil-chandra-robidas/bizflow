import {
  getCustomersReport,
  getFinanceReport,
  getInventoryReport,
  getPurchasesReport,
  getReportFilterOptions,
  getReportsOverview,
  getSalesReport,
} from '../services/reports.service.js';

function csvCell(value) {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[\t\r\n ]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function buildCsv(title, report, columns) {
  const { company, dateRange, filters, generatedAt, rows, export: exportMeta } = report;
  const rangeLabel = dateRange.startDate || dateRange.endDate
    ? `${dateRange.startDate || 'Beginning'} to ${dateRange.endDate || 'Present'}`
    : 'All time';
  const lines = [
    [title],
    ['Company', company.name],
    ['Date range', rangeLabel],
    ['Generated at', generatedAt],
  ];
  for (const [key, value] of Object.entries(filters || {})) {
    if (key !== 'range' && key !== 'startDate' && key !== 'endDate') {
      lines.push([`Filter: ${key}`, value]);
    }
  }
  if (exportMeta?.truncated) {
    lines.push([`Export capped at ${exportMeta.rowLimit} rows; additional matching rows were omitted.`]);
  }
  lines.push(columns.map(([, label]) => label));
  for (const row of rows) {
    lines.push(columns.map(([key]) => row[key]));
  }
  return `\uFEFF${lines.map((line) => line.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

function sendCsv(res, filename, title, report, columns) {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('X-Report-Truncated', String(Boolean(report.export?.truncated)));
  res.status(200).send(buildCsv(title, report, columns));
}

export async function fetchReportsOverview(req, res, next) {
  try {
    res.status(200).json({ success: true, data: await getReportsOverview(req.companyId, req.query) });
  } catch (error) {
    next(error);
  }
}

export async function fetchReportFilters(req, res, next) {
  try {
    res.status(200).json({ success: true, data: await getReportFilterOptions(req.companyId) });
  } catch (error) {
    next(error);
  }
}

export async function fetchSalesReport(req, res, next) {
  try {
    res.status(200).json({ success: true, data: await getSalesReport(req.companyId, req.query) });
  } catch (error) {
    next(error);
  }
}

export async function exportSalesReport(req, res, next) {
  try {
    const report = await getSalesReport(req.companyId, req.query, { exportMode: true });
    sendCsv(res, 'bizflow-sales-report.csv', 'Sales Report', report, [
      ['invoiceNumber', 'Invoice'],
      ['saleDate', 'Sale date'],
      ['customerName', 'Customer'],
      ['orderStatus', 'Order status'],
      ['paymentStatus', 'Payment status'],
      ['grossSales', 'Gross sales'],
      ['recordedPaidAmount', 'Recorded paid amount'],
      ['currentOutstanding', 'Current outstanding order balance'],
    ]);
  } catch (error) {
    next(error);
  }
}

export async function fetchPurchasesReport(req, res, next) {
  try {
    res.status(200).json({ success: true, data: await getPurchasesReport(req.companyId, req.query) });
  } catch (error) {
    next(error);
  }
}

export async function exportPurchasesReport(req, res, next) {
  try {
    const report = await getPurchasesReport(req.companyId, req.query, { exportMode: true });
    sendCsv(res, 'bizflow-purchase-report.csv', 'Purchase Report', report, [
      ['poNumber', 'Purchase order'],
      ['orderDate', 'Order date'],
      ['supplierName', 'Supplier'],
      ['purchaseStatus', 'Purchase status'],
      ['paymentStatus', 'Payment status'],
      ['purchaseAmount', 'Purchase amount'],
      ['currentPaidAmount', 'Current recorded paid amount'],
      ['currentOutstanding', 'Current outstanding purchase balance'],
    ]);
  } catch (error) {
    next(error);
  }
}

export async function fetchInventoryReport(req, res, next) {
  try {
    res.status(200).json({ success: true, data: await getInventoryReport(req.companyId, req.query) });
  } catch (error) {
    next(error);
  }
}

export async function exportInventoryReport(req, res, next) {
  try {
    const report = await getInventoryReport(req.companyId, req.query, { exportMode: true });
    sendCsv(res, 'bizflow-inventory-report.csv', 'Inventory Report', report, [
      ['productName', 'Product'],
      ['sku', 'SKU'],
      ['categoryName', 'Category'],
      ['movementType', 'Movement type'],
      ['quantityChange', 'Quantity change'],
      ['quantityBefore', 'Quantity before'],
      ['quantityAfter', 'Quantity after'],
      ['referenceType', 'Reference type'],
      ['referenceCode', 'Reference'],
      ['createdAt', 'Movement date'],
    ]);
  } catch (error) {
    next(error);
  }
}

export async function fetchCustomersReport(req, res, next) {
  try {
    res.status(200).json({ success: true, data: await getCustomersReport(req.companyId, req.query) });
  } catch (error) {
    next(error);
  }
}

export async function exportCustomersReport(req, res, next) {
  try {
    const report = await getCustomersReport(req.companyId, req.query, { exportMode: true });
    sendCsv(res, 'bizflow-customer-report.csv', 'Customer Activity Report', report, [
      ['name', 'Customer'],
      ['email', 'Email'],
      ['phone', 'Phone'],
      ['status', 'Status'],
      ['totalOrders', 'Total orders'],
      ['grossSales', 'Gross sales'],
      ['receivedPayments', 'Payments received'],
      ['currentOutstanding', 'Current outstanding order balance'],
      ['lastPurchaseDate', 'Last purchase date'],
    ]);
  } catch (error) {
    next(error);
  }
}

export async function fetchFinanceReport(req, res, next) {
  try {
    res.status(200).json({ success: true, data: await getFinanceReport(req.companyId, req.query) });
  } catch (error) {
    next(error);
  }
}

export async function exportFinanceReport(req, res, next) {
  try {
    const report = await getFinanceReport(req.companyId, req.query, { exportMode: true });
    sendCsv(res, 'bizflow-finance-report.csv', 'Finance Activity Report', report, [
      ['entryType', 'Entry type'],
      ['entryNumber', 'Entry number'],
      ['entryDate', 'Entry date'],
      ['category', 'Category'],
      ['title', 'Title'],
      ['partyName', 'Party'],
      ['amount', 'Amount'],
      ['paymentMethod', 'Payment method'],
      ['status', 'Status'],
      ['sourceType', 'Source type'],
    ]);
  } catch (error) {
    next(error);
  }
}
