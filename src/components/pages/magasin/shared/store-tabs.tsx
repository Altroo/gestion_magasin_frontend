'use client';

import { Alert, Box, Tab, Tabs } from '@mui/material';
import { useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useGetMyStoresQuery } from '@/store/services/magasin';
import { useLanguage, useAppSelector } from '@/utils/hooks';
import { getProfilState } from '@/store/selectors';
import { publishChatAIStore } from '@/utils/chatAIStoreScope';
import type { StoreMembershipType } from '@/types/gestionMagasinTypes';

type Props = {
	selectedStoreId?: number;
	onChange: (storeId: number) => void;
	token?: string;
	includeMbrSouth?: boolean;
	compact?: boolean;
	cashierManagement?: boolean;
};

export const isStoreTabVisible = (membership: StoreMembershipType, includeMbrSouth = false) =>
	membership.is_active &&
	membership.store.is_active &&
	!membership.store.is_global_stock &&
	(includeMbrSouth || membership.store.code !== 'mbr-south');

const STORE_TAB_STORAGE_KEY = 'gestion-magasin:selected-store-id';

const getPersistedStoreId = () => {
	if (typeof window === 'undefined') return undefined;
	const value = window.localStorage.getItem(STORE_TAB_STORAGE_KEY);
	const parsed = value ? Number(value) : undefined;
	return Number.isFinite(parsed) ? parsed : undefined;
};

const setPersistedStoreId = (storeId: number) => {
	if (typeof window === 'undefined') return;
	window.localStorage.setItem(STORE_TAB_STORAGE_KEY, String(storeId));
};

export const useSelectedStore = (token?: string, includeMbrSouth = false, cashierManagement = false) => {
	const { data = [], isLoading } = useGetMyStoresQuery(cashierManagement ? 'cashiers' : undefined, { skip: !token });
	const [persistedStoreId] = useState<number | undefined>(() => getPersistedStoreId());
	const searchParams = useSearchParams();
	const requestedStoreId = Number(searchParams.get('store_id'));
	const visibleMemberships = cashierManagement ? data : data.filter((membership) => isStoreTabVisible(membership, includeMbrSouth));
	const persistedStore = visibleMemberships.find((membership) => membership.store.id === persistedStoreId)?.store;
	const requestedStore = visibleMemberships.find((membership) => membership.store.id === requestedStoreId)?.store;
	const defaultStore = requestedStore ?? persistedStore ?? visibleMemberships[0]?.store;
	const globalStore = data.find(
		(membership) => membership.is_active && membership.store.is_active && membership.store.is_global_stock && membership.store.code === 'mbr-south',
	)?.store;
	const globalMembership = data.find(
		(membership) => membership.is_active && membership.store.is_active && membership.store.code === 'mbr-south' && membership.store.is_global_stock,
	);
	return {
		memberships: visibleMemberships,
		defaultStore,
		globalStore,
		globalMembership,
		isLoading,
	};
};

const StoreTabs = ({ selectedStoreId, onChange, token, includeMbrSouth = false, compact = false, cashierManagement = false }: Props) => {
	const router = useRouter();
	const pathname = usePathname();
	const searchParams = useSearchParams();
	const { t } = useLanguage();
	const { data = [] } = useGetMyStoresQuery(cashierManagement ? 'cashiers' : undefined, { skip: !token });

	const stores = data
		.filter((membership) => cashierManagement || isStoreTabVisible(membership, includeMbrSouth))
		.map((membership) => membership.store);
	const visibleActiveStoreId = selectedStoreId ?? stores[0]?.id;
	const profile = useAppSelector(getProfilState);
	const validStoreId = stores.some(store => store.id === visibleActiveStoreId) ? visibleActiveStoreId : undefined;
	useEffect(() => {
		if (!profile.id || !validStoreId) return;
		return publishChatAIStore({pathname, owner: profile.id, storeId: validStoreId});
	}, [pathname, profile.id, validStoreId]);

	if (!stores.length) {
		return <Alert severity="warning">{t.errors.accessDeniedText}</Alert>;
	}

	return (
		<Box
			sx={{
				width: '100%',
				borderBottom: 1,
				borderColor: 'divider',
				mb: compact ? 1 : 2,
				bgcolor: 'background.paper',
			}}
		>
			<Tabs
				value={visibleActiveStoreId ?? false}
				onChange={(_, value: number) => {
					setPersistedStoreId(value);
					onChange(value);
					if (searchParams.has('store_id')) {
						const params = new URLSearchParams(window.location.search);
						params.set('store_id', String(value));
						router.replace(`${pathname}?${params.toString()}${window.location.hash}`, { scroll: false });
					}
				}}
				variant="scrollable"
				allowScrollButtonsMobile
				scrollButtons="auto"
				aria-label={t.magasin.store}
				sx={{
					'& .MuiTabs-indicator': {
						height: 3,
						borderRadius: '3px 3px 0 0',
					},
					'& .MuiTab-root': {
						textTransform: 'none',
						fontSize: '0.95rem',
						fontWeight: 500,
						minHeight: compact ? 44 : 56,
						px: compact ? 2 : 3,
						transition: 'all 0.2s ease',
						'&:hover': {
							backgroundColor: 'action.hover',
						},
						'&.Mui-selected': {
							fontWeight: 600,
						},
					},
					'& .MuiTabs-scrollButtons.Mui-disabled': {
						opacity: 0.3,
					},
				}}
			>
				{stores.map((store) => (
					<Tab key={store.id} value={store.id} label={store.name} />
				))}
			</Tabs>
		</Box>
	);
};

export default StoreTabs;
