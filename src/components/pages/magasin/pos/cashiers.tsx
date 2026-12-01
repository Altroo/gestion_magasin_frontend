'use client';

import { useState, type SubmitEvent } from 'react';
import { Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Stack, TextField } from '@mui/material';
import { Add as AddIcon, MailOutlined as MailOutlinedIcon } from '@mui/icons-material';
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
	| { kind: 'send'; storeId: number; cashier: RegisterCashierType };

const CashierManagement = ({ session }: SessionProps) => {
	const token = useInitAccessToken(session);
	const { t } = useLanguage();
	const isCashRegister = session?.user.is_cash_register === true;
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
	const [managementToken, setManagementToken] = useState('');
	const [unlockOpen, setUnlockOpen] = useState(false);
	const [unlocking, setUnlocking] = useState(false);
	const [unlockError, setUnlockError] = useState('');
	const [action, setAction] = useState<CashierAction | null>(null);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState('');
	const [success, setSuccess] = useState('');

	const startAction = (nextAction: CashierAction) => {
		setError('');
		setSuccess('');
		setUnlockError('');
		setAction(nextAction);
		if (isCashRegister && !managementToken) setUnlockOpen(true);
	};

	const closeUnlock = () => {
		if (unlocking) return;
		setUnlockOpen(false);
		setAction(null);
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
			renderCell: ({ row }) => storeId && !row.has_sale_code && (
				<MobileActionsMenu actions={[{
					label: t.magasin.sendCashierCode,
					icon: <MailOutlinedIcon />,
					onClick: () => startAction({ kind: 'send', storeId, cashier: row }),
					color: 'primary',
					disabled: cashiers.isFetching || !cashiers.currentData,
				}]} />
			),
		},
	];

	const unlock = async (event: SubmitEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (unlocking) return;
		const form = event.currentTarget;
		const password = new FormData(form).get('password');
		form.reset();
		setUnlocking(true);
		setUnlockError('');
		try {
			const { data } = await isAuthenticatedInstance().post<{ management_token: string }>(cashiersUrl + 'unlock/', { password });
			setManagementToken(data.management_token);
			setError('');
			setUnlockOpen(false);
		} catch (failure) {
			const data = (failure as { error?: unknown } | null)?.error;
			setUnlockError(extractApiErrorMessage({ data }, t.errors.genericError));
		} finally {
			setUnlocking(false);
		}
	};

	const submitAction = async (event: SubmitEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (saving || !action) return;
		const form = event.currentTarget;
		const fields = new FormData(form);
		const url = action.kind === 'send' ? `${cashiersUrl}${action.cashier.id}/send-code/` : cashiersUrl;
		const details = action.kind === 'add' ? { name: fields.get('name'), email: fields.get('email') } : {};
		setSaving(true);
		setError('');
		setSuccess('');
		try {
			await isAuthenticatedInstance().post(url, {
				...details,
				...(isCashRegister ? { management_token: managementToken } : {}),
			}, { params: { store: action.storeId }, timeout: 45000 });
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
			if (isCashRegister && data?.status_code === 403) {
				setManagementToken('');
				setUnlockOpen(true);
			}
			if (action.kind === 'send' && (data?.status_code === 404 || data?.status_code === 409)) {
				void cashiers.refetch();
			}
			setError(data?.status_code === 503 ? t.magasin.cashierEmailError : extractApiErrorMessage({ data }, t.errors.genericError));
		} finally {
			setSaving(false);
		}
	};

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
			<Dialog open={!!action && !unlockOpen} onClose={() => !saving && setAction(null)} keepMounted fullWidth maxWidth="xs">
				<Box component="form" onSubmit={(event) => void submitAction(event)}>
					<DialogTitle>{action?.kind === 'send' ? t.magasin.sendCashierCode : t.magasin.addCashier}</DialogTitle>
					<DialogContent>
						<Stack spacing={2} sx={{ pt: 1 }}>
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
							{action?.kind === 'send' ? t.magasin.sendCashierCode : t.magasin.addCashier}
						</Button>
					</DialogActions>
				</Box>
			</Dialog>
			<Dialog open={unlockOpen} onClose={closeUnlock} fullWidth maxWidth="xs">
				<Box component="form" autoComplete="off" onSubmit={(event) => void unlock(event)}>
					<DialogTitle>{t.magasin.unlockCashiers}</DialogTitle>
					<DialogContent>
						<Stack spacing={2} sx={{ pt: 1 }}>
							<TextField name="password" label={t.magasin.cashRegisterPassword} type="password" autoComplete="new-password" autoFocus required disabled={unlocking} />
							{unlockError && <Alert severity="error">{unlockError}</Alert>}
						</Stack>
					</DialogContent>
					<DialogActions>
						<Button onClick={closeUnlock} disabled={unlocking}>{t.common.cancel}</Button>
						<Button type="submit" variant="contained" disabled={unlocking}>{t.magasin.unlockCashiersButton}</Button>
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
			<Protected allow={session?.user.is_cash_register === true}>
				<CashierManagement session={session} />
			</Protected>
		</NavigationBar>
	);
};

export default CashiersClient;
