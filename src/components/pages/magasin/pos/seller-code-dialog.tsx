'use client';

import { useState, type SubmitEvent } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField } from '@mui/material';
import { profilApi } from '@/store/services/account';
import { extractApiErrorMessage, isAuthenticatedInstance } from '@/utils/helpers';
import { useAppDispatch, useLanguage } from '@/utils/hooks';

type Props = { open: boolean; onClose: () => void; offerLater?: boolean };

const codeInput = { htmlInput: { inputMode: 'numeric' as const, maxLength: 4, pattern: '[0-9]{4}' } };

export const SellerCodeDialog = ({ open, onClose, offerLater }: Props) => {
	const { t } = useLanguage();
	const dispatch = useAppDispatch();
	const [code, setCode] = useState('');
	const [confirmation, setConfirmation] = useState('');
	const [error, setError] = useState('');
	const [saving, setSaving] = useState(false);

	const close = () => {
		setCode('');
		setConfirmation('');
		setError('');
		onClose();
	};

	const save = async (event: SubmitEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (saving || !/^[0-9]{4}$/.test(code) || confirmation !== code) return;
		setSaving(true);
		setError('');
		try {
			await isAuthenticatedInstance().put('/account/sale-code/', { code });
			dispatch(profilApi.util.invalidateTags(['Profil']));
			close();
		} catch (failure) {
			const data = (failure as { error?: unknown }).error;
			setError(extractApiErrorMessage({ data }, t.errors.genericError));
		} finally {
			setSaving(false);
		}
	};

	return (
		<Dialog open={open} onClose={() => !saving && close()} fullWidth maxWidth="xs">
			<Box component="form" autoComplete="off" onSubmit={(event) => void save(event)}>
				<DialogTitle>{t.magasin.setupSaleCode}</DialogTitle>
				<DialogContent>
					<Stack spacing={2} sx={{ pt: 1 }}>
						<TextField
							label={t.magasin.saleCode}
							value={code}
							onChange={(event) => setCode(event.target.value.replace(/[^0-9]/g, '').slice(0, 4))}
							type="password"
							autoComplete="new-password"
							slotProps={codeInput}
							disabled={saving}
							required
							autoFocus
						/>
						<TextField
							label={t.magasin.confirmSaleCode}
							value={confirmation}
							onChange={(event) => setConfirmation(event.target.value.replace(/[^0-9]/g, '').slice(0, 4))}
							type="password"
							autoComplete="new-password"
							slotProps={codeInput}
							disabled={saving}
							required
						/>
						{error && <Alert severity="error">{error}</Alert>}
					</Stack>
				</DialogContent>
				<DialogActions>
					<Button onClick={close} disabled={saving}>{offerLater ? t.appUpdate.later : t.common.cancel}</Button>
					<Button type="submit" variant="contained" disabled={saving || code.length !== 4 || confirmation !== code}>
						{t.common.save}
					</Button>
				</DialogActions>
			</Box>
		</Dialog>
	);
};

export const SellerCodePrompt = () => {
	const [open, setOpen] = useState(true);
	return <SellerCodeDialog open={open} onClose={() => setOpen(false)} offerLater />;
};
