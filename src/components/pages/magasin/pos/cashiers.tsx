'use client';

import { useState, type SubmitEvent } from 'react';
import { Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, List, ListItem, ListItemText, Stack, TextField, Typography } from '@mui/material';
import NavigationBar from '@/components/layouts/navigationBar/navigationBar';
import { MagasinSectionCard } from '@/components/pages/magasin/shared/magasin-card';
import StoreTabs, { useSelectedStore } from '@/components/pages/magasin/shared/store-tabs';
import { magasinPageContentSx } from '@/components/pages/magasin/shared/page-layout';
import { useInitAccessToken } from '@/contexts/InitContext';
import { useGetRegisterCashiersQuery } from '@/store/services/magasin';
import { extractApiErrorMessage, isAuthenticatedInstance } from '@/utils/helpers';
import { useLanguage } from '@/utils/hooks';
import type { SessionProps } from '@/types/_initTypes';

const cashiersUrl = (process.env.NEXT_PUBLIC_SALES_ROOT ?? '') + 'cashiers/';

const CashiersClient = ({ session }: SessionProps) => {
	const token = useInitAccessToken(session);
	const { t } = useLanguage();
	const { defaultStore, memberships, isLoading: loadingStores } = useSelectedStore(token);
	const [selectedStoreId, setSelectedStoreId] = useState<number>();
	const storeId = memberships.find((membership) => membership.store.id === selectedStoreId)?.store.id ?? defaultStore?.id;
	const cashiers = useGetRegisterCashiersQuery(storeId ?? 0, { skip: !token || !storeId, refetchOnMountOrArgChange: true });
	const [managementToken, setManagementToken] = useState('');
	const [unlockOpen, setUnlockOpen] = useState(false);
	const [unlocking, setUnlocking] = useState(false);
	const [unlockError, setUnlockError] = useState('');
	const [formOpen, setFormOpen] = useState(false);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState('');
	const [success, setSuccess] = useState('');

	const startAdd = () => {
		setError('');
		setSuccess('');
		if (managementToken) setFormOpen(true);
		else setUnlockOpen(true);
	};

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
			setUnlockOpen(false);
			setFormOpen(true);
		} catch (failure) {
			const data = (failure as { error?: unknown } | null)?.error;
			setUnlockError(extractApiErrorMessage({ data }, t.errors.genericError));
		} finally {
			setUnlocking(false);
		}
	};

	const addCashier = async (event: SubmitEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (saving || !storeId) return;
		const form = event.currentTarget;
		const fields = new FormData(form);
		setSaving(true);
		setError('');
		setSuccess('');
		try {
			await isAuthenticatedInstance().post(cashiersUrl, {
				name: fields.get('name'),
				email: fields.get('email'),
				management_token: managementToken,
			}, { params: { store: storeId }, timeout: 45000 });
			form.reset();
			setFormOpen(false);
			setSuccess(t.magasin.cashierCodeEmailed);
			void cashiers.refetch();
		} catch (failure) {
			const data = (failure as { error?: { status_code?: number } } | null)?.error;
			if (data?.status_code === 403) {
				setManagementToken('');
				setUnlockOpen(true);
			}
			setError(data?.status_code === 503 ? t.magasin.cashierEmailError : extractApiErrorMessage({ data }, t.errors.genericError));
		} finally {
			setSaving(false);
		}
	};

	return (
		<NavigationBar title={t.magasin.cashiers} compact>
			<StoreTabs
				selectedStoreId={storeId}
				onChange={(id) => {
					if (saving) return;
					setSelectedStoreId(id);
					setFormOpen(false);
					setError('');
					setSuccess('');
				}}
				token={token}
				compact
			/>
			<Stack spacing={2} sx={{ ...magasinPageContentSx, mx: 'auto', maxWidth: 860 }}>
				{(loadingStores || cashiers.isLoading) && <CircularProgress size={26} />}
				{cashiers.isError && <Alert severity="error">{t.errors.genericError}</Alert>}
				{success && <Alert severity="success">{success}</Alert>}
				{error && <Alert severity="error">{error}</Alert>}
				{storeId && (
					<MagasinSectionCard>
						{cashiers.currentData?.length ? (
							<List disablePadding>
								{cashiers.currentData.map((cashier) => (
									<ListItem key={cashier.id} disableGutters divider>
										<ListItemText primary={cashier.name} secondary={cashier.email} />
										{!cashier.has_sale_code && (
											<Typography variant="body2" color="text.secondary">{t.magasin.checkoutCodeMissing}</Typography>
										)}
									</ListItem>
								))}
							</List>
						) : cashiers.currentData && <Typography color="text.secondary">{t.magasin.noCashiers}</Typography>}
						{formOpen ? (
							<Stack component="form" spacing={2} sx={{ mt: 2 }} onSubmit={(event) => void addCashier(event)}>
								<TextField name="name" label={t.magasin.cashierName} required disabled={saving} slotProps={{ htmlInput: { maxLength: 100 } }} autoFocus />
								<TextField name="email" type="email" label={t.auth.emailAddress} required disabled={saving} slotProps={{ htmlInput: { maxLength: 254 } }} />
								<Stack direction="row" spacing={1}>
									<Button type="submit" variant="contained" disabled={saving}>{t.magasin.addCashier}</Button>
									<Button onClick={() => setFormOpen(false)} disabled={saving}>{t.common.cancel}</Button>
								</Stack>
							</Stack>
						) : <Button variant="contained" sx={{ mt: 2 }} onClick={startAdd}>{t.magasin.addCashier}</Button>}
					</MagasinSectionCard>
				)}
			</Stack>
			<Dialog open={unlockOpen} onClose={() => !unlocking && setUnlockOpen(false)} fullWidth maxWidth="xs">
				<Box component="form" autoComplete="off" onSubmit={(event) => void unlock(event)}>
					<DialogTitle>{t.magasin.unlockCashiers}</DialogTitle>
					<DialogContent>
						<Stack spacing={2} sx={{ pt: 1 }}>
							<TextField name="password" label={t.magasin.cashRegisterPassword} type="password" autoComplete="new-password" autoFocus required disabled={unlocking} />
							{unlockError && <Alert severity="error">{unlockError}</Alert>}
						</Stack>
					</DialogContent>
					<DialogActions>
						<Button onClick={() => setUnlockOpen(false)} disabled={unlocking}>{t.common.cancel}</Button>
						<Button type="submit" variant="contained" disabled={unlocking}>{t.magasin.unlockCashiersButton}</Button>
					</DialogActions>
				</Box>
			</Dialog>
		</NavigationBar>
	);
};

export default CashiersClient;
