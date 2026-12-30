import EmptyState from './EmptyState.jsx';
import { TableSkeleton } from './Skeleton.jsx';

export default function DataTable({
  columns,
  rows,
  rowKey = (row, idx) => row.id ?? idx,
  loading = false,
  emptyTitle = 'No data available',
  emptyDescription = 'No matching records were found for this period.',
  emptyIcon = 'table_rows',
  onRowClick = null,
  skeletonRows = 4,
}) {
  if (loading) {
    return <TableSkeleton rows={skeletonRows} columns={columns.length} />;
  }

  if (!rows || rows.length === 0) {
    return (
      <EmptyState
        icon={emptyIcon}
        title={emptyTitle}
        description={emptyDescription}
        compact
      />
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead className="bg-surface-container-low border-b border-outline">
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                className={[
                  'px-4 py-3 font-label text-label-sm text-on-surface uppercase whitespace-nowrap',
                  col.align === 'right' ? 'text-right' : '',
                  col.headerClassName || '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-outline">
          {rows.map((row, rowIndex) => (
            <tr
              key={rowKey(row, rowIndex)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={[
                'transition-colors duration-state-change ease-state-change',
                onRowClick
                  ? 'cursor-pointer hover:bg-surface-container-low'
                  : 'hover:bg-surface-container-low/60',
              ].join(' ')}
            >
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={[
                    'px-4 py-3 font-body text-body-md text-on-surface whitespace-nowrap',
                    col.align === 'right' ? 'text-right' : '',
                    col.cellClassName || '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  {col.render ? col.render(row) : row[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
