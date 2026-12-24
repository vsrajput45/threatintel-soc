import React, { useId } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';

export function SortableTable({
  caption,
  columns,
  rows,
  sortBy,
  sortDir,
  onSort,
  onRowClick,
  emptyTitle = 'No matching records found',
  emptyDescription = 'Adjust your filters or add a feed to start collecting indicators.',
  emptyAction = null,
  loading = false,
  page = 1,
  totalPages = 1,
  totalItems = 0,
  onPageChange,
  rowKey = (row) => row.id,
}) {
  const captionId = useId();

  return (
    <div className="soc-card rounded-md overflow-hidden">
      <div
        tabIndex={0}
        role="region"
        aria-labelledby={captionId}
        className="table-region"
      >
        <table className="w-full min-w-[780px] border-collapse text-left text-xs">
          <caption id={captionId} className="sr-only-status">
            {caption}
          </caption>
          <thead className="sticky top-0 z-10 bg-[var(--bg-table-head)] border-b border-[var(--border-default)]">
            <tr>
              {columns.map((col) => {
                const isSorted = col.sortable && sortBy === col.key;
                const ariaSort = isSorted
                  ? sortDir === 'asc'
                    ? 'ascending'
                    : 'descending'
                  : undefined;

                return (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={ariaSort}
                    className={`text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)] select-none whitespace-nowrap ${
                      col.sortable ? 'p-0' : 'px-3.5 py-2.5'
                    } ${col.align === 'right' ? 'text-right' : ''}`}
                  >
                    {col.sortable ? (
                      <button
                        type="button"
                        aria-description="Sortable"
                        onClick={() => onSort?.(col.key)}
                        className={`w-full min-h-[34px] px-3.5 py-2 flex items-center gap-1.5 hover:text-[var(--text-primary)] hover:bg-[var(--text-secondary)]/5 transition-colors cursor-pointer ${
                          col.align === 'right' ? 'justify-end' : 'justify-start'
                        }`}
                      >
                        <span>{col.label}</span>
                        {isSorted ? (
                          sortDir === 'asc' ? (
                            <ArrowUp className="h-3 w-3 text-[var(--accent-primary)]" aria-hidden="true" />
                          ) : (
                            <ArrowDown className="h-3 w-3 text-[var(--accent-primary)]" aria-hidden="true" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-35" aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      col.label
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-[var(--border-subtle)]">
            {loading ? (
              <>
                <tr>
                  <td colSpan={columns.length} className="px-4 py-2 text-[11px] text-[var(--text-secondary)]">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-primary)]" />
                      Loading...
                    </span>
                  </td>
                </tr>
                {Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={`skel-${idx}`} className="animate-pulse">
                    {columns.map((col) => (
                      <td key={col.key} className="px-3.5 py-3">
                        <div className="h-3 rounded bg-[var(--text-secondary)]/15 w-4/5" />
                      </td>
                    ))}
                  </tr>
                ))}
              </>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-6 py-10 text-center">
                  <p className="text-xs font-semibold text-[var(--text-primary)]">{emptyTitle}</p>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-1">{emptyDescription}</p>
                  {emptyAction && (
                    <button
                      type="button"
                      onClick={emptyAction.onClick}
                      className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#00C8FF] text-[#080D18] text-xs font-semibold hover:brightness-110 cursor-pointer"
                    >
                      {emptyAction.label}
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              rows.map((row, idx) => (
                <tr
                  key={rowKey(row)}
                  onClick={() => onRowClick?.(row)}
                  className={`transition-colors ${
                    idx % 2 === 1 ? 'bg-[var(--text-secondary)]/[0.015]' : ''
                  } ${
                    onRowClick
                      ? 'cursor-pointer hover:bg-[var(--accent-primary)]/[0.06]'
                      : 'hover:bg-[var(--text-secondary)]/[0.03]'
                  }`}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`px-3.5 py-2.5 align-middle ${
                        col.align === 'right' ? 'text-right' : ''
                      }`}
                    >
                      {col.render ? col.render(row) : row[col.key]}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {onPageChange && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-table-head)] text-[11px] text-[var(--text-secondary)]">
          <span className="font-mono-tabular">
            PAGE <strong className="text-[var(--text-primary)]">{page}</strong> /{' '}
            <strong className="text-[var(--text-primary)]">{totalPages}</strong> •{' '}
            <span className="text-[var(--text-muted)]">{totalItems.toLocaleString()} RECORDS</span>
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--border-default)] bg-[var(--bg-card)] text-[var(--text-primary)] disabled:opacity-40 hover:border-[var(--accent-primary)]/50 transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--border-default)] bg-[var(--bg-card)] text-[var(--text-primary)] disabled:opacity-40 hover:border-[var(--accent-primary)]/50 transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
