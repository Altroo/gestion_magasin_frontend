'use client';

import { useRef, useState } from 'react';
import { Alert, MenuItem, Snackbar } from '@mui/material';
import { DataGrid, type DataGridProps, type GridValidRowModel, useGridApiContext } from '@mui/x-data-grid';
import { GridToolbar, type GridToolbarProps } from '@mui/x-data-grid/internals';
import { useLanguage } from '@/utils/hooks';
import { createGridCsv, downloadGridFile, readExportTable } from './gridExport';

function ExportToolbar({ csvOptions, ...props }: GridToolbarProps) {
	const apiRef = useGridApiContext();
	const { t } = useLanguage();
	const exporting = useRef(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState(false);

	const download = async (format: 'csv' | 'xlsx', closeMenu: () => void) => {
		closeMenu();
		if (exporting.current) return;
		exporting.current = true;
		setBusy(true);
		try {
			const table = readExportTable(apiRef, csvOptions);
			const fileName = csvOptions?.fileName ?? document.title;
			if (format === 'csv') {
				downloadGridFile(
					new Blob([createGridCsv(table, csvOptions?.delimiter)], { type: 'text/csv;charset=utf-8' }),
					fileName + '.csv',
				);
			} else {
				const { createGridExcel } = await import('./gridExcel');
				const bytes = await createGridExcel(table);
				downloadGridFile(
					new Blob([new Uint8Array(bytes as ArrayBuffer)], {
						type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
					}),
					fileName + '.xlsx',
				);
			}
		} catch {
			setError(true);
		} finally {
			exporting.current = false;
			setBusy(false);
		}
	};

	return (
		<>
			<GridToolbar
				{...props}
				csvOptions={{ ...csvOptions, disableToolbarButton: true }}
				additionalExportMenuItems={csvOptions?.disableToolbarButton ? undefined : (closeMenu) => [
					<MenuItem key="csv" disabled={busy} onClick={() => void download('csv', closeMenu)}>
						{t.common.downloadGridCsv}
					</MenuItem>,
					<MenuItem key="excel" disabled={busy} onClick={() => void download('xlsx', closeMenu)}>
						{t.common.downloadGridExcel}
					</MenuItem>,
				]}
			/>
			<Snackbar open={error} autoHideDuration={6000} onClose={() => setError(false)}>
				<Alert severity="error" onClose={() => setError(false)}>
					{t.common.gridExportError}
				</Alert>
			</Snackbar>
		</>
	);
}

export function ExportableDataGrid<Row extends GridValidRowModel>({ sx = [], ...props }: DataGridProps<Row>) {
	return (
		<DataGrid<Row>
			{...props}
			showToolbar={props.showToolbar ?? true}
			slots={{ toolbar: ExportToolbar, ...props.slots }}
			sx={[
				{
					width: '100%',
					minWidth: 0,
					'& .MuiDataGrid-toolbar': {
						flex: { xs: '0 0 auto', sm: '0 1 1px' },
						flexWrap: { xs: 'wrap', sm: 'nowrap' },
					},
				},
				...(Array.isArray(sx) ? sx : [sx]),
			]}
		/>
	);
}
