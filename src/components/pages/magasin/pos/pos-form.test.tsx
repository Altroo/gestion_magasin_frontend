import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { AppSession } from '@/types/_initTypes';
import { fr } from '@/translations/fr';
import PosClient from './pos-form';

const mockPost = jest.fn();
const mockPrintReceipt = jest.fn().mockResolvedValue(undefined);
const mockOpenCashDrawer = jest.fn();
const mockScan = jest.fn().mockReturnValue({
	unwrap: async () => ({ id: 5, reference: 'SKU', name: 'Article', counter_price: '25.00', available_stock: 3 }),
});
const mockStore = { id: 4, name: 'Magasin test' };
const mockProfile = { current: {} };

jest.mock('@/components/layouts/navigationBar/navigationBar', () => ({
	__esModule: true,
	default: ({ children }: { children: ReactNode }) => children,
}));
jest.mock('@/components/layouts/protected/protected', () => ({
	Protected: ({ children }: { children: ReactNode }) => children,
}));
jest.mock('@/components/pages/magasin/shared/store-tabs', () => ({
	__esModule: true,
	default: () => null,
	useSelectedStore: () => ({
		defaultStore: mockStore,
		memberships: [{ store: mockStore, role: { code: 'vendeur' } }],
	}),
}));
jest.mock('@/contexts/InitContext', () => ({ useInitAccessToken: () => 'test-token' }));
jest.mock('@/hooks/useCustomerDisplay', () => ({ useCustomerDisplay: jest.fn() }));
jest.mock('@/hooks/useReceiptPrinter', () => ({
	useReceiptPrinter: () => ({ autoPrint: true, isReady: true, printReceipt: mockPrintReceipt }),
}));
jest.mock('@/utils/customerDisplay', () => ({ openCashDrawer: (...args: unknown[]) => mockOpenCashDrawer(...args) }));
jest.mock('@/utils/hooks', () => ({
	useAppDispatch: () => jest.fn(),
	useAppSelector: () => mockProfile.current,
	useLanguage: () => ({ t: fr, language: 'fr' }),
	usePermission: () => ({ can_print: true }),
	useToast: () => ({ onError: jest.fn(), onSuccess: jest.fn() }),
}));
jest.mock('next-auth/react', () => ({ getSession: jest.fn() }));
jest.mock('@/utils/helpers', () => ({
	...jest.requireActual('@/utils/helpers'),
	isAuthenticatedInstance: () => ({ post: mockPost }),
}));
jest.mock('@/store/services/magasin', () => ({
	magasinApi: { util: { invalidateTags: jest.fn() } },
	useGetCheckoutSellersQuery: () => ({
		currentData: [{ id: 1, name: 'Alex', has_sale_code: true }, { id: 2, name: 'Sam', has_sale_code: true }],
		refetch: jest.fn(),
	}),
	useGetPaymentModesQuery: () => ({ data: { results: [{ id: 1, code: 'cash', name: 'Espèces' }] } }),
	useLazyScanProductQuery: () => [mockScan, {}],
	useSyncOfflineSalesMutation: () => [jest.fn(), {}],
}));

it('verifies the selected seller before printing and retries the same sale after a connection error', async () => {
	const sale = { id: 8, seller: 2, sale_type: 'normal' };
	mockPost
		.mockRejectedValueOnce({ error: { status_code: 0 } })
		.mockResolvedValueOnce({ data: sale });
	render(<PosClient session={{ user: { pk: 99, is_cash_register: true } } as AppSession} />);
	const scan = screen.getByLabelText(fr.magasin.barcode);
	fireEvent.change(scan, { target: { value: 'SKU' } });
	fireEvent.keyDown(scan, { key: 'Enter' });

	const open = screen.getByRole('button', { name: fr.magasin.confirmAndPrint });
	await waitFor(() => expect(open).toBeEnabled());
	fireEvent.click(open);
	const dialog = screen.getByRole('dialog', { name: fr.magasin.checkoutTitle });
	const seller = within(dialog).getByRole('combobox', { name: fr.magasin.checkoutSeller });
	expect(mockPost).not.toHaveBeenCalled();
	const code = within(dialog).getByLabelText(fr.magasin.saleCode, { exact: false });
	expect(code).toBeDisabled();

	fireEvent.mouseDown(seller);
	fireEvent.click(screen.getByRole('option', { name: 'Sam' }));
	fireEvent.change(code, { target: { value: '0427' } });
	const confirm = within(dialog).getByRole('button', { name: fr.magasin.confirmAndPrint });
	fireEvent.click(confirm);
	await waitFor(() => expect(within(dialog).getByRole('alert')).toHaveTextContent(fr.magasin.checkoutConnectionError));
	expect(mockPrintReceipt).not.toHaveBeenCalled();
	expect(code).toHaveValue('');

	fireEvent.change(code, { target: { value: '0427' } });
	fireEvent.click(confirm);
	await waitFor(() => expect(mockPrintReceipt).toHaveBeenCalledWith(sale, expect.objectContaining({ storeName: mockStore.name })));
	expect(mockOpenCashDrawer).toHaveBeenCalledWith(sale.id);
	const [first, second] = mockPost.mock.calls.map(([, payload]) => payload);
	expect(first).toMatchObject({ store: 4, seller_id: 2, code: '0427', idempotency_key: expect.any(String) });
	expect(second).toEqual(first);
});

it.each([false, true])('shows personal code status without a setup button when configured is %s', (hasCode) => {
	mockProfile.current = { id: 1, can_set_sale_code: true, has_sale_code: hasCode };
	render(<PosClient session={{ user: { pk: 1 } } as AppSession} />);

	expect(screen.getByRole('status')).toHaveTextContent(hasCode ? fr.magasin.sellerCodeReady : fr.magasin.sellerCodePending);
	expect(screen.queryByRole('button', { name: fr.magasin.setupSaleCode })).toBeNull();
	expect(screen.queryByText(fr.magasin.cashRegisterSignIn)).toBeNull();
});
