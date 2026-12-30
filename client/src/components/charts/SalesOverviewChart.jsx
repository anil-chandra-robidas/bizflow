import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCompactCurrency, formatCurrency, formatNumber } from '../../utils/formatters.js';
import EmptyState from '../common/EmptyState.jsx';
import { ChartSkeleton } from '../common/Skeleton.jsx';

function SalesTooltip({ active, payload, label, currencyCode }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload || {};

  return (
    <div className="bg-surface-container border border-outline rounded-md px-3.5 py-2.5 shadow-sm">
      <div className="font-label text-label-sm text-on-surface mb-1.5">
        {row.fullLabel || label}
      </div>
      <div className="flex flex-col gap-1 font-body text-body-md">
        <div className="flex items-center justify-between gap-4">
          <span className="text-on-surface-variant">Invoiced Sales</span>
          <span className="font-label text-on-surface tabular-nums">
            {formatCurrency(row.salesAmount, currencyCode)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-on-surface-variant">Collected</span>
          <span className="font-label text-success-text tabular-nums">
            {formatCurrency(row.paidAmount, currencyCode)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-on-surface-variant">Orders</span>
          <span className="font-label text-on-surface tabular-nums">
            {formatNumber(row.orderCount)}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function SalesOverviewChart({
  data = [],
  currencyCode = 'USD',
  loading = false,
  title = 'Sales Overview',
  subtitle = 'Invoiced order volume and collected payments over time',
}) {
  const hasSalesData = data.some(
    (item) => Number(item.salesAmount || 0) > 0 || Number(item.orderCount || 0) > 0,
  );

  return (
    <div className="bg-surface-container border border-outline rounded-md p-6 shadow-sm flex flex-col gap-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="font-headline text-title-lg text-on-surface">{title}</h2>
          <p className="font-body text-body-md text-on-surface-variant">{subtitle}</p>
        </div>
        <div className="flex items-center gap-4 font-label text-label-sm shrink-0">
          <span className="inline-flex items-center gap-1.5 text-on-surface">
            <span className="w-2.5 h-2.5 rounded-sm bg-primary" />
            Invoiced Sales
          </span>
          <span className="inline-flex items-center gap-1.5 text-on-surface-variant">
            <span className="w-2.5 h-2.5 rounded-sm bg-success" />
            Collected
          </span>
        </div>
      </div>

      {loading ? (
        <ChartSkeleton />
      ) : !hasSalesData ? (
        <EmptyState
          icon="point_of_sale"
          title="No sales orders in this period"
          description="Sales trends will appear here once sales orders are created for the selected date range."
          compact
        />
      ) : (
        <div className="w-full h-60">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="bizflowSalesFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#4F46E5" stopOpacity={0.18} />
                  <stop offset="95%" stopColor="#4F46E5" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="label"
                axisLine={{ stroke: '#E2E8F0' }}
                tickLine={false}
                tick={{ fill: '#64748B', fontSize: 12, fontFamily: 'Inter' }}
                minTickGap={16}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                width={68}
                tick={{ fill: '#64748B', fontSize: 12, fontFamily: 'Inter' }}
                tickFormatter={(val) => formatCompactCurrency(val, currencyCode)}
              />
              <Tooltip content={<SalesTooltip currencyCode={currencyCode} />} />
              <Area
                type="monotone"
                dataKey="salesAmount"
                name="Invoiced Sales"
                stroke="#4F46E5"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#bizflowSalesFill)"
              />
              <Area
                type="monotone"
                dataKey="paidAmount"
                name="Collected"
                stroke="#12853D"
                strokeWidth={2}
                fillOpacity={0}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
