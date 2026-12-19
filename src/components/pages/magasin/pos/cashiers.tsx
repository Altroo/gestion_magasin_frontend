'use client';

import { useState, type SubmitEvent } from 'react';
import { Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Stack, TextField } from '@mui/material';
import { Add as AddIcon, Delete as DeleteIcon, MailOutlined as MailOutlinedIcon, PrintOutlined as PrintOutlinedIcon } from '@mui/icons-material';
import type { GridColDef } from '@mui/x-data-grid';
import NavigationBar from '@/components/layouts/navigationBar/navigationBar';
import { Protected } from '@/components/layouts/protected/protected';
import { magasinPageContainerSx, magasinPageContentSx } from '@/components/pages/magasin/shared/page-layout';
import StoreTabs, { useSelectedStore } from '@/components/pages/magasin/shared/store-tabs';
import TooltipTextCell from '@/components/shared/dataGridCells/tooltipTextCell';
import { createBooleanFilterOperators } from '@/components/shared/dropdownFilter/dropdownFilter';
import MobileActionsMenu from '@/components/shared/mobileActionsMenu/mobileActionsMenu';
import PaginatedDataGrid from '@/components/shared/paginatedDataGrid/paginatedDataGrid';
import { useDataGridPagination } from '@/components/shared/paginatedDataGrid/useDataGridPagination';
import { useInitAccessToken } from '@/contexts/InitContext';
import { usePdfPreview } from '@/providers/pdfPreviewProvider';
import { useGetRegisterCashiersQuery } from '@/store/services/magasin';
import { extractApiErrorMessage, isAuthenticatedInstance } from '@/utils/helpers';
import { useLanguage } from '@/utils/hooks';
import type { SessionProps } from '@/types/_initTypes';
import type { RegisterCashierType } from '@/types/gestionMagasinTypes';

const cashiersUrl = (process.env.NEXT_PUBLIC_SALES_ROOT ?? '') + 'cashiers/';

type CashierAction =
	| { kind: 'add'; storeId: number }
	| { kind: 'send' | 'badge' | 'delete'; storeId: number; cashier: RegisterCashierType };

const CashierManagement = ({ session }: SessionProps) => {
	const token = useInitAccessToken(session);
	const { t } = useLanguage();
	const openPdf = usePdfPreview();
	const { defaultStore, memberships, isLoading: loadingStores } = useSelectedStore(token, false, true);
	const [selectedStoreId, setSelectedStoreId] = useState<number>();
	const storeId = memberships.find((membership) => membership.store.id === selectedStoreId)?.store.id ?? defaultStore?.id;
	const [paginationModel, setPaginationModel, sorting] = useDataGridPagination(10, '', { store_id: storeId });
	const [searchTerm, setSearchTerm] = useState('');
	const [filterParams, setFilterParams] = useState<Record<string, string>>({});
	const cashiers = useGetRegisterCashiersQuery({
		store: storeId,
		search: searchTerm,
		page: paginationModel.page + 1,
		pageSize: paginationModel.pageSize,
		ordering: sorting.ordering,
		...filterParams,
	}, { skip: !token || !storeId, refetchOnMountOrArgChange: true });
	const [action, setAction] = useState<CashierAction | null>(null);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState('');
	const [success, setSuccess] = useState('');

	const startAction = (nextAction: CashierAction) => {
		setError('');
		setSuccess('');
		setAction(nextAction);
	};

	const columns: GridColDef<RegisterCashierType>[] = [
		{
			field: 'name',
			headerName: t.magasin.cashierName,
			flex: 1,
			minWidth: 160,
			renderCell: ({ value }) => <TooltipTextCell>{value}</TooltipTextCell>,
		},
		{
			field: 'email',
			headerName: t.auth.emailAddress,
			flex: 1.2,
			minWidth: 200,
			renderCell: ({ value }) => <TooltipTextCell>{value}</TooltipTextCell>,
		},
		{
			field: 'has_sale_code',
			valueFormatter: (value: boolean) => value ? t.magasin.checkoutCodeReady : t.magasin.checkoutCodeMissing,
			headerName: t.magasin.cashierCodeStatus,
			flex: 0.8,
			minWidth: 155,
			filterOperators: createBooleanFilterOperators<RegisterCashierType>([
				{ value: 'true', label: t.magasin.checkoutCodeReady },
				{ value: 'false', label: t.magasin.checkoutCodeMissing },
			], t.common.all),
			renderCell: ({ row }) => (
				<Chip
					size="small"
					color={row.has_sale_code ? 'success' : 'warning'}
					variant="outlined"
					label={row.has_sale_code ? t.magasin.checkoutCodeReady : t.magasin.checkoutCodeMissing}
					sx={{ fontWeight: 600 }}
				/>
			),
		},
		{
			field: 'actions',
			headerName: t.common.actions,
			minWidth: 112,
			sortable: false,
			filterable: false,
			disableExport: true,
			renderCell: ({ row }) => {
				if (!storeId || cashiers.isFetching || !cashiers.currentData) return null;
				return (
					<MobileActionsMenu actions={[
						{
							label: t.magasin.sendCashierCode,
							icon: <MailOutlinedIcon />,
							onClick: () => startAction({ kind: 'send', storeId, cashier: row }),
							show: !row.has_sale_code,
						},
						{
							label: t.magasin.printCashierBadge,
							icon: <PrintOutlinedIcon />,
							onClick: () => startAction({ kind: 'badge', storeId, cashier: row }),
							show: row.can_print_badge,
						},
						{
							label: t.common.delete,
							icon: <DeleteIcon />,
							color: 'error',
							onClick: () => startAction({ kind: 'delete', storeId, cashier: row }),
							show: row.can_remove,
						},
					]} />
				);
			},
		},
	];

	const submitAction = async (event: SubmitEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (saving || !action) return;
		const form = event.currentTarget;
		const instance = isAuthenticatedInstance();
		const config = { params: { store: action.storeId }, timeout: 45000 };
		const cashierUrl = action.kind === 'add' ? cashiersUrl : `${cashiersUrl}${action.cashier.id}/`;
		setSaving(true);
		setError('');
		setSuccess('');
		try {
			switch (action.kind) {
				case 'add': {
					const fields = new FormData(form);
					const response = await instance.post(cashiersUrl, { name: fields.get('name'), email: fields.get('email') }, config);
					setSuccess(response.status === 200 ? t.magasin.cashierAssigned : t.magasin.cashierCodeEmailed);
					break;
				}
				case 'send':
					await instance.post(`${cashierUrl}send-code/`, {}, config);
					setSuccess(t.magasin.cashierCodeEmailed);
					break;
				case 'delete':
					await instance.delete(cashierUrl, config);
					setSuccess(t.magasin.cashierRemoved);
					break;
				case 'badge': {
					const { data } = await instance.post<Blob>(`${cashierUrl}badge/`, {}, { ...config, responseType: 'blob' });
					openPdf(data, `badge-caissier-${action.cashier.id}.pdf`);
					break;
				}
			}
			form.reset();
			setAction(null);
			const rowRemoved = action.kind === 'delete' || (action.kind === 'send' && filterParams.has_sale_code === 'false');
			if (rowRemoved && paginationModel.page > 0) {
				setPaginationModel((current) => ({ ...current, page: 0 }));
			} else {
				void cashiers.refetch();
			}
		} catch (failure) {
			const data = (failure as { error?: { status_code?: number } } | null)?.error;
			if (action.kind === 'send' && (data?.status_code === 404 || data?.status_code === 409)) {
				void cashiers.refetch();
			}
			if (action.kind === 'badge') void cashiers.refetch();
			setError(data?.status_code === 503 ? t.magasin.cashierEmailError : extractApiErrorMessage({ data }, t.errors.genericError));
		} finally {
			setSaving(false);
		}
	};

	const actionLabels = {
		add: t.magasin.addCashier,
		send: t.magasin.sendCashierCode,
		delete: t.common.delete,
		badge: t.magasin.printCashierBadge,
	};
	const actionLabel = actionLabels[action?.kind ?? 'add'];

	return (
		<>
			<Box sx={{
					...magasinPageContainerSx,
					minWidth: 0,
					'@media (pointer: coarse)': {
						'& .MuiDataGrid-virtualScroller--hasScrollX': {
							touchAction: 'pan-x pan-y',
							overscrollBehaviorX: 'contain',
							scrollbarWidth: 'thin',
							'&::-webkit-scrollbar': { display: 'block', height: 6 },
							'&::-webkit-scrollbar-thumb': { bgcolor: 'action.disabled', borderRadius: 3 },
						},
						'& .MuiDataGrid-scrollbar--horizontal': { display: 'none' },
					},
				}}>
				<StoreTabs
					selectedStoreId={storeId}
					onChange={(id) => {
						setSelectedStoreId(id);
						setPaginationModel((current) => ({ ...current, page: 0 }));
						setSuccess('');
					}}
					token={token}
					cashierManagement
				/>
				<Stack direction="row" spacing={1} sx={{ ...magasinPageContentSx, alignItems: 'center', flexWrap: 'wrap' }}>
					{storeId && (
						<Button variant="contained" startIcon={<AddIcon fontSize="small" />} onClick={() => startAction({ kind: 'add', storeId })}>
							{t.magasin.addCashier}
						</Button>
					)}
					{cashiers.isError && <Alert severity="error">{t.errors.genericError}</Alert>}
					{success && <Alert severity="success">{success}</Alert>}
				</Stack>
				<PaginatedDataGrid
					data={cashiers.data}
					isLoading={loadingStores || cashiers.isFetching}
					columns={columns}
					paginationModel={paginationModel}
					setPaginationModel={setPaginationModel}
					sorting={sorting}
					searchTerm={searchTerm}
					setSearchTerm={(value) => {
						const nextSearch = typeof value === 'function' ? value(searchTerm) : value;
						if (nextSearch !== searchTerm) {
							setSearchTerm(nextSearch);
							setPaginationModel((current) => ({ ...current, page: 0 }));
						}
					}}
					onCustomFilterParamsChange={setFilterParams}
					toolbar={{ quickFilter: true, debounceMs: 500 }}
				/>
			</Box>
			<Dialog open={!!action} onClose={() => !saving && setAction(null)} fullWidth maxWidth="xs">
				<Box component="form" onSubmit={(event) => void submitAction(event)}>
					<DialogTitle>{actionLabel}</DialogTitle>
					<DialogContent>
						<Stack spacing={2} sx={{ pt: 1 }}>
							{action?.kind === 'send' ? (
								<DialogContentText>{t.magasin.sendCashierCodeTo(action.cashier.email)}</DialogContentText>
							) : action?.kind === 'add' && (
								<>
									<TextField name="name" label={t.magasin.cashierName} required disabled={saving} slotProps={{ htmlInput: { maxLength: 100 } }} autoFocus />
									<TextField name="email" type="email" label={t.auth.emailAddress} helperText={t.magasin.cashierAssignmentHint} required disabled={saving} slotProps={{ htmlInput: { maxLength: 254 } }} />
								</>
							)}
							{action?.kind === 'delete' && (
								<DialogContentText>{t.magasin.removeCashierFromStore(action.cashier.name)}</DialogContentText>
							)}
							{action?.kind === 'badge' && (
								<>
									<DialogContentText>{t.magasin.cashierBadgePrintSize(action.cashier.name)}</DialogContentText>
									{action.cashier.has_badge && <Alert severity="warning">{t.magasin.cashierBadgeReplacement}</Alert>}
								</>
							)}
							{error && <Alert severity="error">{error}</Alert>}
						</Stack>
					</DialogContent>
					<DialogActions>
						<Button onClick={() => setAction(null)} disabled={saving}>{t.common.cancel}</Button>
						<Button type="submit" variant="contained" color={action?.kind === 'delete' ? 'error' : 'primary'} disabled={saving}>
							{actionLabel}
						</Button>
					</DialogActions>
				</Box>
			</Dialog>
		</>
	);
};

const CashiersClient = ({ session }: SessionProps) => {
	const { t } = useLanguage();

	return (
		<NavigationBar title={t.magasin.cashiers}>
			<Protected>
				<CashierManagement session={session} />
			</Protected>
		</NavigationBar>
	);
};

export default CashiersClient;
