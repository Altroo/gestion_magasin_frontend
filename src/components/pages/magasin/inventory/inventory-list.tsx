'use client';

import { magasinStatusLabel } from '@/components/pages/magasin/shared/status-labels';
import { runWithCleanup } from '@/utils/runWithCleanup';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Box, Button, Stack } from '@mui/material';
import {
	Add as AddIcon,
	CheckCircle as ValidateIcon,
	Close as CloseIcon,
	Delete as DeleteIcon,
	Edit as EditIcon,
	Visibility as VisibilityIcon,
} from '@mui/icons-material';
import { GridLogicOperator, type GridColDef, type GridFilterModel, type GridRenderCellParams } from '@mui/x-data-grid';
import ActionModals from '@/components/htmlElements/modals/actionModal/actionModals';
import NavigationBar from '@/components/layouts/navigationBar/navigationBar';
import { Protected } from '@/components/layouts/protected/protected';
import { magasinPageContainerSx, magasinPageContentSx } from '@/components/pages/magasin/shared/page-layout';
import { useSelectedStore } from '@/components/pages/magasin/shared/store-tabs';
import { stockWorkflowStatusOptions } from '@/components/pages/magasin/shared/status-labels';
import WorkflowStatusChip from '@/components/pages/magasin/shared/workflow-status-chip';
import ChipSelectFilterBar from '@/components/shared/chipSelectFilter/chipSelectFilterBar';
import TooltipTextCell from '@/components/shared/dataGridCells/tooltipTextCell';
import MobileActionsMenu from '@/components/shared/mobileActionsMenu/mobileActionsMenu';
import PaginatedDataGrid from '@/components/shared/paginatedDataGrid/paginatedDataGrid';
import { useDataGridPagination } from '@/components/shared/paginatedDataGrid/useDataGridPagination';
import { useInitAccessToken } from '@/contexts/InitContext';
import {
	useBulkDeleteInventorySessionsMutation,
	useDeleteInventorySessionMutation,
	useGetInventorySessionsQuery,
	useValidateInventorySessionMutation,
} from '@/store/services/magasin';
import type { SessionProps } from '@/types/_initTypes';
import type { InventorySessionType } from '@/types/gestionMagasinTypes';
import { extractApiErrorMessage, formatDate } from '@/utils/helpers';
import { INVENTORY_ADD, INVENTORY_EDIT, INVENTORY_VIEW } from '@/utils/routes';
import { useLanguage, usePermission, useToast } from '@/utils/hooks';

const InventoryListClient = ({ session }: SessionProps) => {
	const token = useInitAccessToken(session);
	const { t } = useLanguage();
	const permissions = usePermission();
	const router = useRouter();
	const { onSuccess, onError } = useToast();
	const { globalStore } = useSelectedStore(token);
	const storeId = globalStore?.id;
	const [paginationModel, setPaginationModel, sorting] = useDataGridPagination(10, '', { store_id: storeId });
	const [searchTerm, setSearchTerm] = useState('');
	const [filterModel, setFilterModel] = useState<GridFilterModel>({ items: [], logicOperator: GridLogicOperator.And });
	const [customFilterParams, setCustomFilterParams] = useState<Record<string, string>>({});
	const [chipFilterParams, setChipFilterParams] = useState<Record<string, string>>({});
	const [selectedIds, setSelectedIds] = useState<number[]>([]);
	const [deleteTarget, setDeleteTarget] = useState<number | null>(null);
	const [validateTarget, setValidateTarget] = useState<number | null>(null);
	const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false);
	const mergedFilterParams = { ...chipFilterParams, ...customFilterParams };
	const { data, isLoading, refetch } = useGetInventorySessionsQuery(
		{
			store: storeId,
			search: searchTerm,
			page: paginationModel.page + 1,
			pageSize: paginationModel.pageSize,
			ordering: sorting.ordering,
			...mergedFilterParams,
		},
		{ skip: !token || !storeId },
	);
	const [deleteInventory] = useDeleteInventorySessionMutation();
	const [bulkDeleteInventory] = useBulkDeleteInventorySessionsMutation();
	const [validateInventory] = useValidateInventorySessionMutation();

	const chipFilters = [
		{ key: 'status', label: t.magasin.status, paramName: 'status', options: stockWorkflowStatusOptions(t) },
	];
	const handleChipFilterChange = (params: Record<string, string>) => {
		setChipFilterParams(params);
		setPaginationModel((current) => ({ ...current, page: 0 }));
	};

	const handleDelete = async () => {
		if (!deleteTarget) return;
		await runWithCleanup(
			async () => {
				try {
					await deleteInventory({ id: deleteTarget }).unwrap();
					onSuccess(t.magasin.inventoryDeleted);
					setSelectedIds((current) => current.filter((id) => id !== deleteTarget));
					refetch();
				} catch (error) {
					onError(extractApiErrorMessage(error, t.magasin.inventoryDeleteError));
				}
			},
			() => {
				setDeleteTarget(null);
			},
		);
	};

	const handleBulkDelete = async () => {
		await runWithCleanup(
			async () => {
				try {
					await bulkDeleteInventory({ ids: selectedIds }).unwrap();
					onSuccess(t.magasin.inventoryDeleted);
					setSelectedIds([]);
					refetch();
				} catch (error) {
					onError(extractApiErrorMessage(error, t.magasin.inventoryDeleteError));
				}
			},
			() => {
				setShowBulkDeleteModal(false);
			},
		);
	};

	const handleValidate = async () => {
		if (!validateTarget) return;
		await runWithCleanup(
			async () => {
				try {
					await validateInventory({ id: validateTarget }).unwrap();
					onSuccess(t.magasin.inventoryValidated);
					refetch();
				} catch (error) {
					onError(extractApiErrorMessage(error, t.magasin.inventoryValidateError));
				}
			},
			() => {
				setValidateTarget(null);
			},
		);
	};

	const columns: GridColDef[] = [
		{
			field: 'code',
			valueFormatter: (value: string | null) => value ?? '-',
			headerName: t.magasin.reference,
			flex: 0.8,
			minWidth: 130,
			renderCell: (params: GridRenderCellParams<InventorySessionType>) => (
				<TooltipTextCell>{params.value ?? '-'}</TooltipTextCell>
			),
		},
		{
			field: 'title',
			headerName: t.magasin.inventory,
			flex: 1.4,
			minWidth: 180,
			renderCell: (params: GridRenderCellParams<InventorySessionType>) => (
				<TooltipTextCell fontWeight={600}>{params.value}</TooltipTextCell>
			),
		},
		{
			field: 'store_name',
			valueFormatter: (value: string | null) => value ?? '-',
			headerName: t.magasin.store,
			flex: 1,
			minWidth: 140,
			renderCell: (params: GridRenderCellParams<InventorySessionType>) => (
				<TooltipTextCell>{params.value ?? '-'}</TooltipTextCell>
			),
		},
		{
			field: 'inventory_date',
			valueFormatter: (value: string | null) => formatDate(value),
			headerName: t.magasin.inventoryCountDate,
			flex: 0.8,
			minWidth: 140,
			renderCell: (params: GridRenderCellParams<InventorySessionType>) => (
				<TooltipTextCell>{formatDate(params.value as string)}</TooltipTextCell>
			),
		},
		{
			field: 'status',
			valueFormatter: (value: string | null) => magasinStatusLabel(t, value),
			headerName: t.magasin.status,
			flex: 0.7,
			minWidth: 140,
			renderCell: (params: GridRenderCellParams<InventorySessionType>) => (
				<WorkflowStatusChip t={t} status={params.value as string} />
			),
		},
		{
			field: 'actions',
			headerName: t.common.actions,
			minWidth: 150,
			sortable: false,
			filterable: false,
			renderCell: (params: GridRenderCellParams<InventorySessionType>) => (
				<MobileActionsMenu
					actions={[
						{
							label: t.common.view,
							icon: <VisibilityIcon />,
							onClick: () => router.push(INVENTORY_VIEW(params.row.id, storeId)),
							color: 'info',
							show: permissions.can_view,
						},
						{
							label: t.common.edit,
							icon: <EditIcon />,
							onClick: () => router.push(INVENTORY_EDIT(params.row.id, storeId)),
							color: 'primary',
							show: permissions.can_create && params.row.status === 'draft',
						},
						{
							label: t.magasin.validateInventory,
							icon: <ValidateIcon />,
							onClick: () => setValidateTarget(params.row.id),
							color: 'success',
							show: permissions.can_create && params.row.status === 'draft',
						},
						{
							label: t.common.delete,
							icon: <DeleteIcon />,
							onClick: () => setDeleteTarget(params.row.id),
							color: 'error',
							show: permissions.can_delete && params.row.status !== 'validated',
						},
					]}
				/>
			),
		},
	];

	return (
		<NavigationBar title={t.magasin.inventory}>
			<Protected permission="can_view">
				<Box sx={magasinPageContainerSx}>
					<Box sx={magasinPageContentSx}>
						<Stack
							direction="row"
							spacing={1}
							sx={{
								flexWrap: 'wrap',
							}}
						>
							{permissions.can_create && (
								<Button
									variant="contained"
									startIcon={<AddIcon fontSize="small" />}
									onClick={() => router.push(INVENTORY_ADD(storeId))}
								>
									{t.magasin.newInventory}
								</Button>
							)}
							{permissions.can_delete && selectedIds.length > 0 && (
								<Button
									variant="outlined"
									color="error"
									startIcon={<DeleteIcon fontSize="small" />}
									onClick={() => setShowBulkDeleteModal(true)}
								>
									{t.common.delete} ({selectedIds.length})
								</Button>
							)}
						</Stack>
					</Box>
					<ChipSelectFilterBar filters={chipFilters} onFilterChange={handleChipFilterChange} />
					<PaginatedDataGrid
						data={data}
						isLoading={isLoading}
						columns={columns}
						paginationModel={paginationModel}
						setPaginationModel={setPaginationModel}
						sorting={sorting}
						searchTerm={searchTerm}
						setSearchTerm={setSearchTerm}
						filterModel={filterModel}
						onFilterModelChange={setFilterModel}
						onCustomFilterParamsChange={setCustomFilterParams}
						toolbar={{ quickFilter: true, debounceMs: 500 }}
						checkboxSelection={permissions.can_delete}
						selectedIds={selectedIds}
						onSelectionChange={setSelectedIds}
					/>
				</Box>
			</Protected>
			{deleteTarget && (
				<ActionModals
					title={t.magasin.deleteInventoryTitle}
					body={t.magasin.deleteInventoryBody}
					titleIcon={<DeleteIcon />}
					titleIconColor="#D32F2F"
					actions={[
						{
							text: t.common.cancel,
							active: false,
							onClick: () => setDeleteTarget(null),
							icon: <CloseIcon />,
							color: '#6B6B6B',
						},
						{ text: t.common.delete, active: true, onClick: handleDelete, icon: <DeleteIcon />, color: '#D32F2F' },
					]}
				/>
			)}
			{showBulkDeleteModal && (
				<ActionModals
					title={t.magasin.deleteInventoryTitle}
					body={t.magasin.deleteInventoryBody}
					titleIcon={<DeleteIcon />}
					titleIconColor="#D32F2F"
					actions={[
						{
							text: t.common.cancel,
							active: false,
							onClick: () => setShowBulkDeleteModal(false),
							icon: <CloseIcon />,
							color: '#6B6B6B',
						},
						{ text: t.common.delete, active: true, onClick: handleBulkDelete, icon: <DeleteIcon />, color: '#D32F2F' },
					]}
				/>
			)}
			{validateTarget && (
				<ActionModals
					title={t.magasin.validateInventory}
					body={t.magasin.inventoryDetails}
					titleIcon={<ValidateIcon />}
					titleIconColor="#2E7D32"
					actions={[
						{
							text: t.common.cancel,
							active: false,
							onClick: () => setValidateTarget(null),
							icon: <CloseIcon />,
							color: '#6B6B6B',
						},
						{
							text: t.magasin.validateInventory,
							active: true,
							onClick: handleValidate,
							icon: <ValidateIcon />,
							color: '#2E7D32',
						},
					]}
				/>
			)}
		</NavigationBar>
	);
};

export default InventoryListClient;
