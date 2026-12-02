'use client';

import { useState, type SubmitEvent } from 'react';
import { Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Stack, TextField } from '@mui/material';
import { Add as AddIcon, MailOutlined as MailOutlinedIcon, PrintOutlined as PrintOutlinedIcon } from '@mui/icons-material';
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
import { useGetRegisterCashiersQuery } from '@/store/services/magasin';
import { extractApiErrorMessage, isAuthenticatedInstance } from '@/utils/helpers';
import { useLanguage } from '@/utils/hooks';
import type { SessionProps } from '@/types/_initTypes';
import type { RegisterCashierType } from '@/types/gestionMagasinTypes';

const cashiersUrl = (process.env.NEXT_PUBLIC_SALES_ROOT ?? '') + 'cashiers/';

type CashierAction =
	| { kind: 'add'; storeId: number }
	| { kind: 'send' | 'badge'; storeId: number; cashier: RegisterCashierType };

const CashierManagement = ({ session }: SessionProps) => {
	const token = useInitAccessToken(session);
	const { t } = useLanguage();
	const { defaultStore, memberships, isLoading: loadingStores } = useSelectedStore(token);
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
			minWidth: 104,
			sortable: false,
			filterable: false,
			disableExport: true,
			renderCell: ({ row }) => storeId && (!row.has_sale_code || row.can_print_badge) && (
				<MobileActionsMenu actions={[
					{
						label: t.magasin.sendCashierCode,
						icon: <MailOutlinedIcon />,
						onClick: () => startAction({ kind: 'send', storeId, cashier: row }),
						color: 'primary',
						show: !row.has_sale_code,
						disabled: cashiers.isFetching || !cashiers.currentData,
					},
					{
						label: t.magasin.printCashierBadge,
						icon: <PrintOutlinedIcon />,
						onClick: () => startAction({ kind: 'badge', storeId, cashier: row }),
						color: 'primary',
						show: row.can_print_badge === true,
						disabled: cashiers.isFetching || !cashiers.currentData,
					},
				]} />
			),
		},
	];

	const submitAction = async (event: SubmitEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (saving || !action) return;
		if (action.kind === 'badge') {
			const preview = window.open('', '_blank');
			if (!preview) {
				setError(t.magasin.cashierBadgePopupBlocked);
				return;
			}
			preview.opener = null;
			setSaving(true);
			setError('');
			try {
				const { data } = await isAuthenticatedInstance().post<Blob>(
					`${cashiersUrl}${action.cashier.id}/badge/`,
					{},
					{ params: { store: action.storeId }, responseType: 'blob', timeout: 15000 },
				);
				const url = URL.createObjectURL(data);
				preview.location.replace(url);
				window.setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);
				setAction(null);
				void cashiers.refetch();
			} catch {
				preview.close();
				setError(t.magasin.cashierBadgeError);
				void cashiers.refetch();
			} finally {
				setSaving(false);
			}
			return;
		}
		const form = event.currentTarget;
		const fields = new FormData(form);
		const url = action.kind === 'send' ? `${cashiersUrl}${action.cashier.id}/send-code/` : cashiersUrl;
		const details = action.kind === 'add' ? { name: fields.get('name'), email: fields.get('email') } : {};
		setSaving(true);
		setError('');
		setSuccess('');
		try {
			await isAuthenticatedInstance().post(url, details, { params: { store: action.storeId }, timeout: 45000 });
			form.reset();
			setAction(null);
			setSuccess(t.magasin.cashierCodeEmailed);
			if (action.kind === 'send' && filterParams.has_sale_code === 'false' && paginationModel.page > 0) {
				setPaginationModel((current) => ({ ...current, page: 0 }));
			} else {
				void cashiers.refetch();
			}
		} catch (failure) {
			const data = (failure as { error?: { status_code?: number } } | null)?.error;
			if (action.kind === 'send' && (data?.status_code === 404 || data?.status_code === 409)) {
				void cashiers.refetch();
			}
			setError(data?.status_code === 503 ? t.magasin.cashierEmailError : extractApiErrorMessage({ data }, t.errors.genericError));
		} finally {
			setSaving(false);
		}
	};

	const actionLabel = action?.kind === 'badge' ? t.magasin.printCashierBadge
		: action?.kind === 'send' ? t.magasin.sendCashierCode : t.magasin.addCashier;

	return (
		<>
			<Box sx={magasinPageContainerSx}>
				<StoreTabs
					selectedStoreId={storeId}
					onChange={(id) => {
						setSelectedStoreId(id);
						setPaginationModel((current) => ({ ...current, page: 0 }));
						setSuccess('');
					}}
					token={token}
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
							{action?.kind === 'badge' && (
								<>
									<DialogContentText>{t.magasin.cashierBadgePrintSize(action.cashier.name)}</DialogContentText>
									{action.cashier.has_badge && (
										<Alert severity="warning">{t.magasin.cashierBadgeReplacement}</Alert>
									)}
								</>
							)}
							{action?.kind === 'send' ? (
								<DialogContentText>{t.magasin.sendCashierCodeTo(action.cashier.email)}</DialogContentText>
							) : action?.kind === 'add' && (
								<>
									<TextField name="name" label={t.magasin.cashierName} required disabled={saving} slotProps={{ htmlInput: { maxLength: 100 } }} autoFocus />
									<TextField name="email" type="email" label={t.auth.emailAddress} required disabled={saving} slotProps={{ htmlInput: { maxLength: 254 } }} />
								</>
							)}
							{error && <Alert severity="error">{error}</Alert>}
						</Stack>
					</DialogContent>
					<DialogActions>
						<Button onClick={() => setAction(null)} disabled={saving}>{t.common.cancel}</Button>
						<Button type="submit" variant="contained" disabled={saving}>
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
