import {
	GRID_CHECKBOX_SELECTION_FIELD,
	type GridApi,
	type GridColDef,
	type GridCsvExportOptions,
} from '@mui/x-data-grid';
import { defaultGetRowsToExport, getColumnsToExport } from '@mui/x-data-grid/internals';
import type { RefObject } from 'react';

export type ExportCell = string | number | boolean;
export type ExportColumn = { title: string; image: boolean; width: number };
export type ExportTable = { columns: ExportColumn[]; rows: ExportCell[][] };

const imageFields = new Set(['photo', 'avatar', 'logo']);

function isDataColumn(column: GridColDef) {
	return column.type !== 'actions' && column.field !== 'actions' && column.field !== GRID_CHECKBOX_SELECTION_FIELD;
}

function textValue(value: unknown): ExportCell {
	if (typeof value === 'string' || typeof value === 'boolean') return value;
	if (typeof value === 'number' && Number.isFinite(value)) return value;
	if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : value.toLocaleDateString('fr-FR');
	if (Array.isArray(value))
		return value
			.map(textValue)
			.filter((cell) => cell !== '')
			.join(', ');
	return '';
}

function photoUrl(value: unknown): string {
	if (typeof value !== 'string' || !value.trim()) return '';
	try {
		const url = new URL(value, window.location.href);
		return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
	} catch {
		return '';
	}
}

export function readExportTable(apiRef: RefObject<GridApi>, options: GridCsvExportOptions = {}): ExportTable {
	const columns = getColumnsToExport({ apiRef, options }).filter(isDataColumn);
	const rowIds = (options.getRowsToExport ?? defaultGetRowsToExport)({ apiRef });
	return {
		columns: columns.map(({ field, headerName, computedWidth }) => ({
			title: headerName ?? field,
			image: imageFields.has(field),
			width: computedWidth,
		})),
		rows: rowIds.map((id) =>
			columns.map(({ field }) => {
				const { formattedValue, value } = apiRef.current.getCellParams(id, field);
				const cell = formattedValue ?? value;
				return imageFields.has(field) ? photoUrl(cell) : textValue(cell);
			}),
		),
	};
}

export function createGridCsv({ columns, rows }: ExportTable, delimiter = ';') {
	const escapeCell = (value: ExportCell) => {
		const text = String(value);
		// Prevent spreadsheet formulas while preserving negative numeric values and the table’s dash placeholder.
		const formula =
			typeof value === 'string' &&
			text !== '-' &&
			/^(?:\s*[=+\-@]|[\r\n\t])/.test(text) &&
			!/^[+\-](?:\d+(?:[ \u00a0\u202f]\d{3})*(?:[.,]\d+)?|\d{1,3}(?:,\d{3})+(?:\.\d+)?)(?:[ \u00a0\u202f](?:MAD|EUR|USD|Dhs|avail\.|dispo\.)|[ \u00a0\u202f]?%)?(?![\s\S])/.test(text);
		return '"' + (formula ? "'" : '') + text.replaceAll('"', '""') + '"';
	};
	return (
		'\uFEFF' +
		[columns.map(({ title }) => title), ...rows].map((row) => row.map(escapeCell).join(delimiter)).join('\r\n')
	);
}

export function downloadGridFile(blob: Blob, fileName: string) {
	const url = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = url;
	link.download = fileName;
	document.body.append(link);
	link.click();
	link.remove();
	setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
