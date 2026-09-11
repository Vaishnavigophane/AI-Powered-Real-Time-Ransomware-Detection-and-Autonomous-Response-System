import type { ReactNode } from "react";

export interface Column<T> {
  header: string;
  render: (row: T) => ReactNode;
  width?: string;
}

interface Props<T> {
  columns: Column<T>[];
  rows: T[];
  keyField: (row: T) => string;
  onRowClick?: (row: T) => void;
  emptyLabel?: string;
}

export default function Table<T>({ columns, rows, keyField, onRowClick, emptyLabel = "No records match your filters." }: Props<T>) {
  if (rows.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-1 py-16 text-center">
        <p className="text-sm text-ink-400">{emptyLabel}</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-base-600">
            {columns.map((c) => (
              <th key={c.header} style={{ width: c.width }} className="px-4 py-2.5 text-xs font-medium text-ink-500">
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={keyField(row)}
              onClick={() => onRowClick?.(row)}
              className={`border-b border-base-700 last:border-b-0 ${onRowClick ? "cursor-pointer hover:bg-base-700/50" : ""}`}
            >
              {columns.map((c) => (
                <td key={c.header} className="px-4 py-3 align-middle text-ink-200">
                  {c.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
