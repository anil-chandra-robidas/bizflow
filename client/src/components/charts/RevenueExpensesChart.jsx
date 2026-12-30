import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCompactCurrency, formatCurrency } from '../../utils/formatters.js';
import EmptyState from '../common/EmptyState.jsx';
import { ChartSkeleton } from '../common/Skeleton.jsx';

function CustomTooltip({ active, payload, label, currencyCode }) {
  if (!active || !payload || payload.length === 0) return null;
  const fullLabel = payload[0]?.payload?.fullLabel || label;

  return (
    <div className="bg-surface-container border border-outline rounded-md px-3.5 py-2.5 shadow-sm">
      <div className="font-label text-label-sm text-on-surface mb-1.5">{fullLabel}</div>
      <div className="flex flex-col gap-1">
        {payload.map((entry) => (
          <div key={entry.dataKey} className="flex items-center justify-between gap-4 font-body text-body-md">
            <span className="inline-flex items-center gap-1.5 text-on-surface-variant">
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: entry.color }}
              />
              <span>{entry.name}</span>
            </span>
            <span className="font-label text-on-surface tabular-nums">
              {formatCurrency(entry.value, currencyCode)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function RevenueExpensesChart({
  data = [],
  currencyCode = 'USD',
  loading = false,
  title = 'Monthly Revenue vs Expenses',
  subtitle = 'Cash flow performance across received income and paid expenses',
}) {
  const hasNonZeroData = data.some(
    (item) => Number(item.revenue || 0) > 0 || Number(item.expenses || 0) > 0,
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
            Revenue
          </span>
          <span className="inline-flex items-center gap-1.5 text-on-surface-variant">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#CBD5E1]" />
            Expenses
          </span>
        </div>
      </div>

      {loading ? (
        <ChartSkeleton />
      ) : !hasNonZeroData ? (
        <EmptyState
          icon="bar_chart"
          title="No revenue or expense activity yet"
          description="Monthly cash flow bars will populate automatically as income and expenses are recorded."
          compact
        />
      ) : (
        <div className="w-full h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={6}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="label"
                axisLine={{ stroke: '#E2E8F0' }}
                tickLine={false}
                tick={{ fill: '#64748B', fontSize: 12, fontFamily: 'Inter' }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                width={68}
                tick={{ fill: '#64748B', fontSize: 12, fontFamily: 'Inter' }}
                tickFormatter={(val) => formatCompactCurrency(val, currencyCode)}
              />
              <Tooltip
                cursor={{ fill: '#F1F5F9' }}
                content={<CustomTooltip currencyCode={currencyCode} />}
              />
              <Bar
                dataKey="revenue"
                name="Revenue"
                fill="#4F46E5"
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
              />
              <Bar
                dataKey="expenses"
                name="Expenses"
                fill="#CBD5E1"
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
