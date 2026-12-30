import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import DataTable from '../../../components/common/DataTable.jsx';
import DateRangeFilter from '../../../components/common/DateRangeFilter.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import Pagination from '../../../components/common/Pagination.jsx';
import StatCard from '../../../components/common/StatCard.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import { formatCurrency, formatDate, formatDateTime, formatNumber } from '../../../utils/formatters.js';
import {
  downloadReportRequest,
} from '../services/reportsApi.js';
import {
  fetchReportFiltersThunk,
  fetchReportThunk,
  selectReportsState,
} from '../store/reportsSlice.js';
import { buildReportQuery, getReportChartModel } from '../utils/reportData.js';
import '../reports.css';

const REPORTS = {
  sales: {
    title: 'Sales Report',
    subtitle: 'Order totals, recorded receipts, refunds, and current order balances.',
    route: '/reports/sales',
    statuses: {
      label: 'Order status',
      key: 'orderStatus',
      options: ['draft', 'confirmed', 'processing', 'shipped', 'completed', 'cancelled'],
    },
    extraFilters: ['customer', 'product', 'paymentStatus'],
    cards: (summary, currency) => [
      ['Sales orders', formatNumber(summary.orderCount), 'receipt_long', 'primary'],
      ['Gross sales', formatCurrency(summary.grossSales, currency), 'trending_up', 'success'],
      ['Received payments', formatCurrency(summary.receivedPayments, currency), 'payments', 'primary'],
      ['Refunds', formatCurrency(summary.refunds, currency), 'currency_exchange', 'warning'],
      ['Current outstanding', formatCurrency(summary.currentOutstanding, currency), 'pending_actions', 'warning'],
    ],
    columns: (currency) => [
      { key: 'invoiceNumber', label: 'Invoice', render: (row) => <Link className="text-primary underline" to={`/sales/${row.id}`}>{row.invoiceNumber}</Link> },
      { key: 'saleDate', label: 'Sale date', render: (row) => formatDate(row.saleDate) },
      { key: 'customerName', label: 'Customer' },
      { key: 'orderStatus', label: 'Order status' },
      { key: 'paymentStatus', label: 'Payment status' },
      { key: 'grossSales', label: 'Gross sales', align: 'right', render: (row) => formatCurrency(row.grossSales, currency) },
      { key: 'recordedPaidAmount', label: 'Recorded paid', align: 'right', render: (row) => formatCurrency(row.recordedPaidAmount, currency) },
      { key: 'currentOutstanding', label: 'Current balance', align: 'right', render: (row) => formatCurrency(row.currentOutstanding, currency) },
    ],
  },
  purchases: {
    title: 'Purchase Report',
    subtitle: 'Purchase orders, stored paid amounts, suppliers, products, and current balances.',
    route: '/reports/purchases',
    statuses: {
      label: 'Purchase status',
      key: 'purchaseStatus',
      options: ['draft', 'ordered', 'partial_received', 'received', 'cancelled'],
    },
    extraFilters: ['supplier', 'product', 'paymentStatus'],
    cards: (summary, currency) => [
      ['Purchase orders', formatNumber(summary.orderCount), 'shopping_cart', 'primary'],
      ['Purchase amount', formatCurrency(summary.purchaseAmount, currency), 'inventory_2', 'primary'],
      ['Current paid amount', formatCurrency(summary.currentPaidAmount, currency), 'payments', 'success'],
      ['Current outstanding', formatCurrency(summary.currentOutstanding, currency), 'pending_actions', 'warning'],
    ],
    columns: (currency) => [
      { key: 'poNumber', label: 'Purchase order', render: (row) => <Link className="text-primary underline" to={`/purchases/${row.id}`}>{row.poNumber}</Link> },
      { key: 'orderDate', label: 'Order date', render: (row) => formatDate(row.orderDate) },
      { key: 'supplierName', label: 'Supplier' },
      { key: 'purchaseStatus', label: 'Purchase status' },
      { key: 'paymentStatus', label: 'Payment status' },
      { key: 'purchaseAmount', label: 'Purchase amount', align: 'right', render: (row) => formatCurrency(row.purchaseAmount, currency) },
      { key: 'currentPaidAmount', label: 'Current paid', align: 'right', render: (row) => formatCurrency(row.currentPaidAmount, currency) },
      { key: 'currentOutstanding', label: 'Current balance', align: 'right', render: (row) => formatCurrency(row.currentOutstanding, currency) },
    ],
  },
  inventory: {
    title: 'Inventory Report',
    subtitle: 'Current stock from product balances and dated movements from the inventory ledger.',
    extraFilters: ['product', 'movementType', 'categoryId'],
    cards: (summary) => [
      ['Current quantity', formatNumber(summary.currentQuantity), 'inventory_2', 'primary'],
      ['Products', formatNumber(summary.productCount), 'category', 'primary'],
      ['Low stock', formatNumber(summary.lowStockCount), 'warning', 'warning'],
      ['Out of stock', formatNumber(summary.outOfStockCount), 'production_quantity_limits', 'danger'],
      ['Stock in / out', `${formatNumber(summary.stockInQuantity)} / ${formatNumber(summary.stockOutQuantity)}`, 'swap_vert', 'success'],
      ['Adjustments', formatNumber(summary.adjustmentCount), 'tune', 'primary'],
    ],
    columns: () => [
      { key: 'productName', label: 'Product', render: (row) => <Link className="text-primary underline" to={`/products/${row.productId}`}>{row.productName}</Link> },
      { key: 'sku', label: 'SKU' },
      { key: 'categoryName', label: 'Category' },
      { key: 'movementType', label: 'Movement' },
      { key: 'quantityChange', label: 'Change', align: 'right' },
      { key: 'quantityBefore', label: 'Before', align: 'right' },
      { key: 'quantityAfter', label: 'After', align: 'right' },
      { key: 'referenceCode', label: 'Reference' },
      { key: 'createdAt', label: 'Date', render: (row) => formatDateTime(row.createdAt) },
    ],
  },
  customers: {
    title: 'Customer Activity Report',
    subtitle: 'Sales, completed receipts, and current balances by customer.',
    extraFilters: ['customer'],
    cards: (summary, currency) => [
      ['Customers', formatNumber(summary.customerCount), 'groups', 'primary'],
      ['Sales orders', formatNumber(summary.totalOrders), 'receipt_long', 'primary'],
      ['Gross sales', formatCurrency(summary.grossSales, currency), 'trending_up', 'success'],
      ['Payments received', formatCurrency(summary.receivedPayments, currency), 'payments', 'primary'],
      ['Current outstanding', formatCurrency(summary.currentOutstanding, currency), 'pending_actions', 'warning'],
    ],
    columns: (currency) => [
      { key: 'name', label: 'Customer', render: (row) => <Link className="text-primary underline" to={`/customers/${row.id}`}>{row.name}</Link> },
      { key: 'email', label: 'Email' },
      { key: 'status', label: 'Status' },
      { key: 'totalOrders', label: 'Orders', align: 'right' },
      { key: 'grossSales', label: 'Gross sales', align: 'right', render: (row) => formatCurrency(row.grossSales, currency) },
      { key: 'receivedPayments', label: 'Payments received', align: 'right', render: (row) => formatCurrency(row.receivedPayments, currency) },
      { key: 'currentOutstanding', label: 'Current balance', align: 'right', render: (row) => formatCurrency(row.currentOutstanding, currency) },
      { key: 'lastPurchaseDate', label: 'Last purchase', render: (row) => formatDate(row.lastPurchaseDate) },
    ],
  },
  finance: {
    title: 'Finance Report',
    subtitle: 'Recorded income and expense entries, with pending activity shown separately.',
    statuses: {
      label: 'Entry status',
      key: 'entryStatus',
      options: ['pending', 'received', 'paid', 'cancelled'],
    },
    extraFilters: ['category', 'paymentMethod'],
    cards: (summary, currency) => [
      ['Received income', formatCurrency(summary.receivedIncome, currency), 'trending_up', 'success'],
      ['Pending income', formatCurrency(summary.pendingIncome, currency), 'hourglass_top', 'warning'],
      ['Paid expenses', formatCurrency(summary.paidExpenses, currency), 'trending_down', 'danger'],
      ['Pending expenses', formatCurrency(summary.pendingExpenses, currency), 'hourglass_bottom', 'warning'],
      ['Recorded net movement', formatCurrency(summary.recordedNetMovement, currency), 'calculate', 'primary'],
    ],
    columns: (currency) => [
      { key: 'entryNumber', label: 'Entry', render: (row) => <Link className="text-primary underline" to={`/finance/${row.entryType === 'income' ? 'income' : 'expenses'}/${row.id}`}>{row.entryNumber}</Link> },
      { key: 'entryType', label: 'Type' },
      { key: 'entryDate', label: 'Entry date', render: (row) => formatDate(row.entryDate) },
      { key: 'category', label: 'Category' },
      { key: 'title', label: 'Title' },
      { key: 'amount', label: 'Amount', align: 'right', render: (row) => formatCurrency(row.amount, currency) },
      { key: 'paymentMethod', label: 'Payment method' },
      { key: 'status', label: 'Status' },
    ],
  },
};

function ChartPanel({ title, data, currency, mode = 'line', bars = [], lines = [] }) {
  const Chart = mode === 'bar' ? BarChart : LineChart;
  const hasData = data?.length > 0;
  return (
    <section className="reports-print-card bg-surface-container border border-outline rounded-md p-5 flex flex-col gap-3">
      <h2 className="font-headline text-title-lg text-on-surface">{title}</h2>
      {!hasData ? (
        <p className="font-body text-body-md text-on-surface-variant py-8 text-center">No matching activity for this range.</p>
      ) : (
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <Chart data={data} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey={mode === 'bar' && data[0]?.label ? 'label' : 'period'} tickFormatter={(value) => formatDate(value)} />
              <YAxis tickFormatter={(value) => currency ? formatCurrency(value, currency, { maximumFractionDigits: 0 }) : formatNumber(value)} />
              <Tooltip
                labelFormatter={(value) => formatDate(value)}
                formatter={(value, name) => [currency ? formatCurrency(value, currency) : formatNumber(value), name]}
              />
              <Legend />
              {mode === 'bar'
                ? bars.map((bar) => <Bar key={bar.key} dataKey={bar.key} name={bar.name} fill={bar.color} radius={[4, 4, 0, 0]} />)
                : lines.map((line) => <Line key={line.key} type="monotone" dataKey={line.key} name={line.name} stroke={line.color} strokeWidth={2} dot={false} />)}
            </Chart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

function reportCharts(type, data, currency) {
  const model = getReportChartModel(type, data);
  return (
    <ChartPanel
      title={model.title}
      data={model.data}
      currency={model.currency ? currency : null}
      mode={model.bars ? 'bar' : 'line'}
      bars={model.bars || []}
      lines={model.lines || []}
    />
  );
}

function BreakdownTable({ title, rows, columns }) {
  return (
    <section className="reports-print-card bg-surface-container border border-outline rounded-md overflow-hidden">
      <h2 className="px-4 py-3 font-headline text-title-md text-on-surface border-b border-outline">{title}</h2>
      {rows?.length ? (
        <DataTable columns={columns} rows={rows} />
      ) : (
        <p className="px-4 py-6 text-center font-body text-body-md text-on-surface-variant">No matching activity.</p>
      )}
    </section>
  );
}

function reportBreakdowns(type, data, currency) {
  if (type === 'sales') {
    return (
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <BreakdownTable title="Sales by customer" rows={data.customers} columns={[
          { key: 'customerName', label: 'Customer' },
          { key: 'orderCount', label: 'Orders', align: 'right' },
          { key: 'grossSales', label: 'Gross sales', align: 'right', render: (row) => formatCurrency(row.grossSales, currency) },
        ]} />
        <BreakdownTable title="Sales by product" rows={data.products} columns={[
          { key: 'productName', label: 'Product' },
          { key: 'sku', label: 'SKU' },
          { key: 'unitsSold', label: 'Units', align: 'right' },
          { key: 'grossSales', label: 'Gross sales', align: 'right', render: (row) => formatCurrency(row.grossSales, currency) },
        ]} />
      </div>
    );
  }
  if (type === 'purchases') {
    return (
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <BreakdownTable title="Purchases by supplier" rows={data.suppliers} columns={[
          { key: 'supplierName', label: 'Supplier' },
          { key: 'orderCount', label: 'Orders', align: 'right' },
          { key: 'purchaseAmount', label: 'Purchase amount', align: 'right', render: (row) => formatCurrency(row.purchaseAmount, currency) },
        ]} />
        <BreakdownTable title="Purchases by product" rows={data.products} columns={[
          { key: 'productName', label: 'Product' },
          { key: 'sku', label: 'SKU' },
          { key: 'unitsOrdered', label: 'Units', align: 'right' },
          { key: 'purchaseAmount', label: 'Purchase amount', align: 'right', render: (row) => formatCurrency(row.purchaseAmount, currency) },
        ]} />
      </div>
    );
  }
  if (type === 'finance') {
    return (
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <BreakdownTable title="Income and expenses by category" rows={data.categories} columns={[
          { key: 'entryType', label: 'Type' },
          { key: 'category', label: 'Category' },
          { key: 'status', label: 'Status' },
          { key: 'total', label: 'Recorded amount', align: 'right', render: (row) => formatCurrency(row.total, currency) },
        ]} />
        <BreakdownTable title="Payment method breakdown" rows={data.paymentMethods} columns={[
          { key: 'entryType', label: 'Type' },
          { key: 'paymentMethod', label: 'Method' },
          { key: 'status', label: 'Status' },
          { key: 'total', label: 'Recorded amount', align: 'right', render: (row) => formatCurrency(row.total, currency) },
        ]} />
      </div>
    );
  }
  return null;
}

function FilterInput({ label, value, onChange, type = 'text', children }) {
  return (
    <label className="flex flex-col gap-1 font-label text-label-sm text-on-surface-variant">
      {label}
      {children || (
        <input
          type={type}
          value={value || ''}
          maxLength={100}
          onChange={(event) => onChange(event.target.value)}
          className="min-w-36 rounded border border-outline bg-surface-container px-3 py-2 font-body text-body-md text-on-surface"
        />
      )}
    </label>
  );
}

export default function ReportDetailPage({ type }) {
  const dispatch = useDispatch();
  const { company, hasPermission } = useAuth();
  const reportsState = useSelector(selectReportsState);
  const config = REPORTS[type];
  const data = reportsState.reports[type];
  const loading = Boolean(reportsState.loadingReports[type]);
  const error = reportsState.errors[type];
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState('');
  const [exportError, setExportError] = useState('');
  const [filters, setFilters] = useState({
    range: '30d',
    startDate: '',
    endDate: '',
    page: 1,
    limit: 20,
    search: '',
    customer: '',
    supplier: '',
    product: '',
    category: '',
    categoryId: '',
    movementType: '',
    paymentStatus: '',
    orderStatus: '',
    purchaseStatus: '',
    entryStatus: '',
    paymentMethod: '',
  });
  const query = useMemo(() => buildReportQuery(filters), [filters]);
  const currency = company?.currencyCode || data?.company?.currencyCode || 'USD';

  useEffect(() => {
    if (type === 'inventory') dispatch(fetchReportFiltersThunk());
  }, [dispatch, type]);

  useEffect(() => {
    if (filters.pendingApply) return undefined;
    const timer = setTimeout(() => dispatch(fetchReportThunk({ type, params: query })), 250);
    return () => clearTimeout(timer);
  }, [dispatch, filters.pendingApply, query, type]);

  function updateFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value, page: 1 }));
    setExportMessage('');
    setExportError('');
  }

  function updateDateRange(value) {
    setFilters((current) => ({
      ...current,
      ...value,
      pendingApply: Boolean(value.pendingApply),
      page: 1,
    }));
  }

  async function exportCsv() {
    setExporting(true);
    setExportError('');
    setExportMessage('');
    try {
      const { data: file, headers } = await downloadReportRequest(type, query);
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = `bizflow-${type}-report.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setExportMessage(headers['x-report-truncated'] === 'true'
        ? 'CSV downloaded with the 5,000-row export limit applied.'
        : 'CSV report downloaded.');
    } catch (requestError) {
      setExportError(requestError.response?.data?.message || requestError.message || 'CSV export failed.');
    } finally {
      setExporting(false);
    }
  }

  const cards = data && config.cards(data.summary || {}, currency);
  let chart = data && reportCharts(type, data, currency);
  if (type === 'inventory' && data?.summary) {
    chart = (
      <>
        {chart}
        <section className="reports-print-card bg-surface-container border border-outline rounded-md p-5">
          <h2 className="font-headline text-title-lg text-on-surface">Low-stock products</h2>
          {data.lowStock.length ? (
            <ul className="mt-3 divide-y divide-outline">
              {data.lowStock.slice(0, 12).map((product) => (
                <li key={product.id} className="py-2 flex justify-between gap-4">
                  <Link className="text-primary underline" to={`/products/${product.id}`}>{product.name} ({product.sku})</Link>
                  <span>{formatNumber(product.stockQuantity)} / {formatNumber(product.minStockLevel)} {product.unit}</span>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-on-surface-variant">No low-stock products.</p>}
        </section>
        <section className="reports-print-card bg-surface-container border border-outline rounded-md p-5">
          <h2 className="font-headline text-title-lg text-on-surface">Out-of-stock products</h2>
          {data.outOfStock.length ? (
            <ul className="mt-3 divide-y divide-outline">
              {data.outOfStock.slice(0, 12).map((product) => (
                <li key={product.id} className="py-2 flex justify-between gap-4">
                  <Link className="text-primary underline" to={`/products/${product.id}`}>{product.name} ({product.sku})</Link>
                  <span>{formatNumber(product.stockQuantity)} / {formatNumber(product.minStockLevel)} {product.unit}</span>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-on-surface-variant">No out-of-stock products.</p>}
        </section>
      </>
    );
  }

  if (!config) return null;

  return (
    <div className="reports-print-area flex flex-col gap-6">
      <PageHeader
        title={config.title}
        subtitle={config.subtitle}
        actions={
          <div className="reports-print-hide flex flex-wrap gap-2">
            {hasPermission('reports:export') && (
              <button type="button" onClick={exportCsv} disabled={exporting} className="rounded border border-outline px-4 py-2.5 font-label text-label-lg disabled:opacity-60">
                {exporting ? 'Exporting…' : 'Export CSV'}
              </button>
            )}
            <button type="button" onClick={() => window.print()} className="rounded bg-primary px-4 py-2.5 font-label text-label-lg text-on-primary">
              Print
            </button>
          </div>
        }
      />
      <div className="reports-print-hide bg-surface-container border border-outline rounded-md p-4 flex flex-col gap-4">
        <DateRangeFilter
          range={filters.range}
          startDate={filters.startDate}
          endDate={filters.endDate}
          onChange={updateDateRange}
          disabled={loading}
        />
        <div className="flex flex-wrap items-end gap-3">
          {type !== 'inventory' && (
            <FilterInput label="Search" value={filters.search} onChange={(value) => updateFilter('search', value)} />
          )}
          {config.statuses && (
            <FilterInput label={config.statuses.label} value={filters[config.statuses.key]} onChange={(value) => updateFilter(config.statuses.key, value)}>
              <select value={filters[config.statuses.key]} onChange={(event) => updateFilter(config.statuses.key, event.target.value)} className="min-w-40 rounded border border-outline bg-surface-container px-3 py-2 font-body text-body-md text-on-surface">
                <option value="">All statuses</option>
                {config.statuses.options.map((status) => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}
              </select>
            </FilterInput>
          )}
          {config.extraFilters.includes('paymentStatus') && (
            <FilterInput label="Payment status" value={filters.paymentStatus} onChange={(value) => updateFilter('paymentStatus', value)}>
              <select value={filters.paymentStatus} onChange={(event) => updateFilter('paymentStatus', event.target.value)} className="min-w-40 rounded border border-outline bg-surface-container px-3 py-2 font-body text-body-md text-on-surface">
                <option value="">All payment statuses</option>
                {['pending', 'partial', 'paid', 'overdue', ...(type === 'sales' ? ['refunded'] : [])].map((status) => <option key={status} value={status}>{status}</option>)}
              </select>
            </FilterInput>
          )}
          {config.extraFilters.includes('customer') && <FilterInput label="Customer" value={filters.customer} onChange={(value) => updateFilter('customer', value)} />}
          {config.extraFilters.includes('supplier') && <FilterInput label="Supplier" value={filters.supplier} onChange={(value) => updateFilter('supplier', value)} />}
          {config.extraFilters.includes('product') && <FilterInput label="Product / SKU" value={filters.product} onChange={(value) => updateFilter('product', value)} />}
          {config.extraFilters.includes('movementType') && (
            <FilterInput label="Movement type" value={filters.movementType} onChange={(value) => updateFilter('movementType', value)}>
              <select value={filters.movementType} onChange={(event) => updateFilter('movementType', event.target.value)} className="min-w-44 rounded border border-outline bg-surface-container px-3 py-2 font-body text-body-md text-on-surface">
                <option value="">All movements</option>
                {['opening_stock', 'purchase_in', 'sale_out', 'sale_return', 'adjustment_in', 'adjustment_out', 'damage_out'].map((movement) => <option key={movement} value={movement}>{movement.replaceAll('_', ' ')}</option>)}
              </select>
            </FilterInput>
          )}
          {config.extraFilters.includes('categoryId') && (
            <FilterInput label="Category" value={filters.categoryId} onChange={(value) => updateFilter('categoryId', value)}>
              <select value={filters.categoryId} onChange={(event) => updateFilter('categoryId', event.target.value)} className="min-w-40 rounded border border-outline bg-surface-container px-3 py-2 font-body text-body-md text-on-surface">
                <option value="">All categories</option>
                {(reportsState.filters?.categories || []).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </FilterInput>
          )}
          {config.extraFilters.includes('category') && <FilterInput label="Category" value={filters.category} onChange={(value) => updateFilter('category', value)} />}
          {config.extraFilters.includes('paymentMethod') && (
            <FilterInput label="Payment method" value={filters.paymentMethod} onChange={(value) => updateFilter('paymentMethod', value)}>
              <select value={filters.paymentMethod} onChange={(event) => updateFilter('paymentMethod', event.target.value)} className="min-w-40 rounded border border-outline bg-surface-container px-3 py-2 font-body text-body-md text-on-surface">
                <option value="">All methods</option>
                {['cash', 'card', 'bank_transfer', 'check', 'online'].map((method) => <option key={method} value={method}>{method.replaceAll('_', ' ')}</option>)}
              </select>
            </FilterInput>
          )}
        </div>
      </div>
      {error && <AlertBanner variant="error" message={error} />}
      {type === 'inventory' && reportsState.filtersError && <AlertBanner variant="error" message={reportsState.filtersError} />}
      {exportError && <AlertBanner variant="error" message={exportError} />}
      {exportMessage && <AlertBanner variant="success" message={exportMessage} />}
      {data && (
        <div className="font-body text-body-sm text-on-surface-variant flex flex-col gap-1">
          <div className="flex items-center gap-2">
            {data.company.logoUrl && <img src={data.company.logoUrl} alt="" className="max-h-8 max-w-24 object-contain" />}
            <span>{data.company.name} · {data.dateRange.startDate || data.dateRange.endDate
              ? `${data.dateRange.startDate || 'Beginning'} to ${data.dateRange.endDate || 'Present'}`
              : 'All time'} · Generated {formatDateTime(data.generatedAt)}</span>
          </div>
          <span>
            Filters: {Object.entries(data.filters || {})
              .filter(([key]) => !['range', 'startDate', 'endDate'].includes(key))
              .map(([key, value]) => `${key}=${value}`)
              .join(', ') || 'None'}
          </span>
        </div>
      )}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        {loading && !data
          ? Array.from({ length: 5 }).map((_, index) => <StatCard key={index} loading />)
          : cards?.map(([label, value, icon, tone]) => (
            <StatCard key={label} label={label} value={value} icon={icon} iconTone={tone} trendTone={tone} loading={loading && !data} />
          ))}
      </section>
      {type === 'finance' && <AlertBanner variant="info" message="Recorded net movement is received income minus paid expenses. It is not profit; payments mirrored in income or expenses are not added again." />}
      {type === 'purchases' && <AlertBanner variant="info" message="Paid amounts and outstanding balances are current order values, not historical balances as of the selected date." />}
      {type === 'customers' && <AlertBanner variant="info" message="Outstanding balances are current order balances for orders in the selected date range; they are not historical receivable aging." />}
      {chart}
      {data && reportBreakdowns(type, data, currency)}
      <section className="reports-print-card bg-surface-container border border-outline rounded-md overflow-hidden">
        <div className="px-4 py-3 border-b border-outline">
          <h2 className="font-headline text-title-lg text-on-surface">{config.title} details</h2>
        </div>
        <DataTable
          columns={config.columns(currency)}
          rows={data?.rows || []}
          loading={loading && !data}
          emptyTitle="No matching records"
          emptyDescription="Try a wider date range or remove one of the filters."
        />
        {data?.pagination && (
          <div className="reports-print-hide">
            <Pagination
              page={data.pagination.page}
              totalPages={data.pagination.totalPages}
              total={data.pagination.total}
              limit={data.pagination.limit}
              itemLabel={type}
              onPageChange={(page) => updateFilter('page', page)}
            />
          </div>
        )}
      </section>
    </div>
  );
}
