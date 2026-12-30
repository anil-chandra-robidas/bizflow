import { Link, useLocation } from 'react-router-dom';
import { getBreadcrumbsForPath } from './navigationConfig.js';

export default function Breadcrumbs({ items = null }) {
  const { pathname } = useLocation();
  const crumbs = items || getBreadcrumbsForPath(pathname);

  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-2 font-label text-label-lg min-w-0">
      {crumbs.map((crumb, index) => {
        const isLast = index === crumbs.length - 1;
        return (
          <div key={`${crumb.label}-${index}`} className="flex items-center gap-2 min-w-0">
            {index > 0 && (
              <span className="text-on-surface-variant select-none shrink-0" aria-hidden="true">
                /
              </span>
            )}
            {crumb.to && !isLast ? (
              <Link
                to={crumb.to}
                className="text-on-surface-variant hover:text-on-surface transition-colors duration-state-change truncate"
              >
                {crumb.label}
              </Link>
            ) : (
              <span
                aria-current={isLast ? 'page' : undefined}
                className={
                  isLast
                    ? 'text-on-surface font-semibold truncate'
                    : 'text-on-surface-variant truncate'
                }
              >
                {crumb.label}
              </span>
            )}
          </div>
        );
      })}
    </nav>
  );
}
