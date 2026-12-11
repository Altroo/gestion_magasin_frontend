'use client';

import { runWithCleanup } from '@/utils/runWithCleanup';
import { ChangeEvent, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Box, Button, Chip, CircularProgress, IconButton, Stack, Typography } from '@mui/material';
import {
	Add as AddIcon,
	Cancel as CancelIcon,
	CheckCircle as CheckCircleIcon,
	Close as CloseIcon,
	Delete as DeleteIcon,
	Edit as EditIcon,
	Email as EmailIcon,
	FileUpload as FileUploadIcon,
	Visibility as VisibilityIcon,
} from '@mui/icons-material';
import { GridColDef, GridFilterModel, GridLogicOperator, GridRenderCellParams } from '@mui/x-data-grid';
import ActionModals from '@/components/htmlElements/modals/actionModal/actionModals';
import DarkTooltip from '@/components/htmlElements/tooltip/darkTooltip/darkTooltip';
import NavigationBar from '@/components/layouts/navigationBar/navigationBar';
import { Protected } from '@/components/layouts/protected/protected';
import { magasinPageContainerSx, magasinPageContentSx } from '@/components/pages/magasin/shared/page-layout';
import { useSelectedStore } from '@/components/pages/magasin/shared/store-tabs';
import TooltipTextCell from '@/components/shared/dataGridCells/tooltipTextCell';
import MobileActionsMenu from '@/components/shared/mobileActionsMenu/mobileActionsMenu';
import PaginatedDataGrid from '@/components/shared/paginatedDataGrid/paginatedDataGrid';
import { useDataGridPagination } from '@/components/shared/paginatedDataGrid/useDataGridPagination';
import ChipSelectFilterBar from '@/components/shared/chipSelectFilter/chipSelectFilterBar';
import { createBooleanFilterOperators } from '@/components/shared/dropdownFilter/dropdownFilter';
import { createNumericFilterOperators } from '@/components/shared/numericFilter/numericFilterOperator';
import { useInitAccessToken } from '@/contexts/InitContext';
import {
	useBulkDeleteProductsMutation,
	useDeleteProductMutation,
	useGetCategoriesQuery,
	useGetProductsQuery,
	useGetProductUnitsQuery,
	useImportProductsMutation,
	useSendCSVExampleEmailMutation,
} from '@/store/services/magasin';
import { CATALOG_ADD, CATALOG_EDIT, CATALOG_VIEW } from '@/utils/routes';
import { extractApiErrorMessage, formatNumber } from '@/utils/helpers';
import { useLanguage, usePermission, useToast } from '@/utils/hooks';
import type { SessionProps } from '@/types/_initTypes';
import type { ProductType } from '@/types/gestionMagasinTypes';

const roleCanManage = (role?: string) => role === 'direction' || role === 'responsable';

const CatalogClient = ({ session }: SessionProps) => {
	const token = useInitAccessToken(session);
	const { t } = useLanguage();
	const permissions = usePermission();
	const router = useRouter();
	const { onSuccess, onError } = useToast();
	const { globalStore, globalMembership } = useSelectedStore(token);
	const storeId = globalStore?.id;
	const canManageStore = permissions.is_staff || roleCanManage(globalMembership?.role.code);
	const fileInputRef = useRef<HTMLInputElement | null>(null);

	const [paginationModel, setPaginationModel, sorting] = useDataGridPagination(10, '', { store_id: storeId });
	const [searchTerm, setSearchTerm] = useState('');
	const [filterModel, setFilterModel] = useState<GridFilterModel>({ items: [], logicOperator: GridLogicOperator.And });
	const [customFilterParams, setCustomFilterParams] = useState<Record<string, string>>({});
	const [chipFilterParams, setChipFilterParams] = useState<Record<string, string>>({});
	const [selectedIds, setSelectedIds] = useState<number[]>([]);
	const [deleteTarget, setDeleteTarget] = useState<number | null>(null);
	const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false);

	const { data, isLoading, refetch } = useGetProductsQuery(
		{
			store: storeId,
			search: searchTerm,
			page: paginationModel.page + 1,
			pageSize: paginationModel.pageSize,
			ordering: sorting.ordering,
			...customFilterParams,
			...chipFilterParams,
		},
		{ skip: !token || !storeId },
	);

	const [deleteProduct] = useDeleteProductMutation();
	const [bulkDeleteProducts] = useBulkDeleteProductsMutation();
	const [importProducts, importState] = useImportProductsMutation();
	const [sendCSVExampleEmail, sendGuideState] = useSendCSVExampleEmailMutation();
	const { data: categories } = useGetCategoriesQuery(undefined, { skip: !token });
	const { data: productUnits } = useGetProductUnitsQuery(undefined, { skip: !token });

	const resetSelection = () => setSelectedIds([]);

	const handleImport = async (event: ChangeEvent<HTMLInputElement>) => {
		const file = event.target.files?.[0];
		event.target.value = '';
		if (!file || !storeId) {
			return;
		}
		try {
			await importProducts({ store: storeId, file }).unwrap();
			onSuccess(t.magasin.importArticles);
			refetch();
		} catch (error) {
			onError(extractApiErrorMessage(error, t.errors.genericError));
		}
	};

	const handleSendImportGuide = async () => {
		if (!storeId) {
			return;
		}
		try {
			await sendCSVExampleEmail({ store: storeId }).unwrap();
			onSuccess(t.magasin.importArticlesGuideEmailSent);
		} catch (error) {
			onError(extractApiErrorMessage(error, t.magasin.importArticlesGuideEmailError));
		}
	};

	const deleteHandler = async () => {
		if (!deleteTarget) return;
		await runWithCleanup(
			async () => {
				try {
					await deleteProduct({ id: deleteTarget, store: storeId }).unwrap();
					onSuccess(t.magasin.productDeleted);
					setSelectedIds((current) => current.filter((id) => id !== deleteTarget));
					refetch();
				} catch (error) {
					onError(extractApiErrorMessage(error, t.magasin.productDeleteError));
				}
			},
			() => {
				setDeleteTarget(null);
			},
		);
	};

	const bulkDeleteHandler = async () => {
		await runWithCleanup(
			async () => {
				try {
					await bulkDeleteProducts({ ids: selectedIds, store: storeId }).unwrap();
					onSuccess(t.magasin.bulkProductsDeleted(selectedIds.length));
					resetSelection();
					refetch();
				} catch (error) {
					onError(extractApiErrorMessage(error, t.magasin.productDeleteError));
				}
			},
			() => {
				setShowBulkDeleteModal(false);
			},
		);
	};

	const booleanFilterOptions = [
		{ value: 'true', label: t.common.yes },
		{ value: 'false', label: t.common.no },
	];

	const chipFilters = [
		{
			key: 'category',
			label: t.magasin.category,
			paramName: 'category_ids',
			options: (categories?.results ?? []).map((category) => ({ id: String(category.id), nom: category.name })),
		},
		{
			key: 'unit',
			label: t.magasin.unit,
			paramName: 'unit_ids',
			options: (productUnits?.results ?? []).map((unit) => ({ id: String(unit.id), nom: unit.name })),
		},
		{
			key: 'active',
			label: t.users.active,
			paramName: 'is_active',
			options: [
				{ id: 'true', nom: t.users.active },
				{ id: 'false', nom: t.users.inactive },
			],
		},
	];

	const columns: GridColDef[] = [
		{
			field: 'reference',
			valueFormatter: (value: string | null) => value ?? '-',
			headerName: t.magasin.reference,
			flex: 1,
			minWidth: 120,
			renderCell: (params: GridRenderCellParams<ProductType>) => (
				<DarkTooltip title={params.value ?? '-'}>
					<Typography variant="body2" noWrap>
						{params.value ?? '-'}
					</Typography>
				</DarkTooltip>
			),
		},
		{
			field: 'barcode',
			valueFormatter: (value: string | null) => value ?? '-',
			headerName: t.magasin.barcodeValue,
			flex: 1,
			minWidth: 130,
			renderCell: (params: GridRenderCellParams<ProductType>) => (
				<DarkTooltip title={params.value ?? '-'}>
					<Typography variant="body2" noWrap>
						{params.value ?? '-'}
					</Typography>
				</DarkTooltip>
			),
		},
		{
			field: 'name',
			headerName: t.magasin.product,
			flex: 1.8,
			minWidth: 180,
			renderCell: (params: GridRenderCellParams<ProductType>) => (
				<DarkTooltip title={params.value}>
					<Typography
						variant="body2"
						noWrap
						sx={{
							fontWeight: 600,
						}}
					>
						{params.value}
					</Typography>
				</DarkTooltip>
			),
		},
		{
			field: 'category_name',
			valueFormatter: (value: string | null) => value ?? '-',
			headerName: t.magasin.category,
			flex: 1,
			minWidth: 130,
			renderCell: (params: GridRenderCellParams<ProductType>) => (
				<TooltipTextCell>{params.value ?? '-'}</TooltipTextCell>
			),
		},
		{
			field: 'unit_name',
			valueFormatter: (value: string | null) => value ?? '-',
			headerName: t.magasin.unit,
			flex: 0.8,
			minWidth: 110,
			renderCell: (params: GridRenderCellParams<ProductType>) => (
				<TooltipTextCell>{params.value ?? '-'}</TooltipTextCell>
			),
		},
		{
			field: 'counter_price',
			valueFormatter: (value: string) => formatNumber(value) + ' Dhs',
			headerName: t.magasin.counterPrice,
			flex: 0.9,
			minWidth: 120,
			filterOperators: createNumericFilterOperators(),
			renderCell: (params: GridRenderCellParams<ProductType>) => (
				<TooltipTextCell title={`${formatNumber(params.value as string)} Dhs`} color="primary" fontWeight={600}>
					{formatNumber(params.value as string)} Dhs
				</TooltipTextCell>
			),
		},
		{
			field: 'available_stock',
			valueFormatter: (value: string | null) => value ?? '-',
			headerName: t.magasin.currentStock,
			flex: 0.8,
			minWidth: 120,
			filterOperators: createNumericFilterOperators(),
			renderCell: (params: GridRenderCellParams<ProductType>) => (
				<TooltipTextCell>{params.value ?? '-'}</TooltipTextCell>
			),
		},
		{
			field: 'min_stock',
			valueFormatter: (value: string | null, row: { default_stock_alert: string }) => value ?? row.default_stock_alert,
			headerName: t.magasin.minimumStock,
			flex: 0.8,
			minWidth: 130,
			filterOperators: createNumericFilterOperators(),
			renderCell: (params: GridRenderCellParams<ProductType>) => (
				<TooltipTextCell>{params.value ?? params.row.default_stock_alert}</TooltipTextCell>
			),
		},
		{
			field: 'is_active',
			valueFormatter: (value: boolean) => value ? t.users.active : t.users.inactive,
			headerName: t.users.active,
			flex: 0.7,
			minWidth: 100,
			filterOperators: createBooleanFilterOperators(booleanFilterOptions, t.common.all),
			renderCell: (params: GridRenderCellParams<ProductType>) => {
				const isActive = Boolean(params.value);

				return (
					<DarkTooltip title={isActive ? t.users.active : t.users.inactive}>
						<Chip
							icon={isActive ? <CheckCircleIcon fontSize="small" /> : <CancelIcon fontSize="small" />}
							label={isActive ? t.users.active : t.users.inactive}
							color={isActive ? 'success' : 'error'}
							size="small"
							variant="outlined"
							sx={{ fontWeight: 600 }}
						/>
					</DarkTooltip>
				);
			},
		},
		{
			field: 'actions',
			headerName: t.common.actions,
			flex: 1,
			minWidth: 140,
			sortable: false,
			filterable: false,
			renderCell: (params: GridRenderCellParams<ProductType>) => {
				const actions = [
					{
						label: t.common.view,
						icon: <VisibilityIcon />,
						onClick: () => router.push(CATALOG_VIEW(params.row.id, storeId)),
						color: 'info' as const,
						show: permissions.can_view,
					},
					{
						label: t.common.edit,
						icon: <EditIcon />,
						onClick: () => router.push(CATALOG_EDIT(params.row.id, storeId)),
						color: 'primary' as const,
						show: permissions.can_edit && canManageStore,
					},
					{
						label: t.common.delete,
						icon: <DeleteIcon />,
						onClick: () => setDeleteTarget(params.row.id),
						color: 'error' as const,
						show: permissions.can_delete && canManageStore,
					},
				];

				return <MobileActionsMenu actions={actions} />;
			},
		},
	];

	return (
		<NavigationBar title={t.magasin.catalog}>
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
							{permissions.can_create && canManageStore && (
								<Button
									variant="contained"
									startIcon={<AddIcon fontSize="small" />}
									onClick={() => router.push(CATALOG_ADD(storeId))}
								>
									{t.magasin.newProduct}
								</Button>
							)}
							{selectedIds.length > 0 && permissions.can_delete && canManageStore && (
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
					<ChipSelectFilterBar filters={chipFilters} onFilterChange={setChipFilterParams} columns={2} />
					<input ref={fileInputRef} hidden type="file" accept=".xlsx,.xls" onChange={handleImport} />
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
						checkboxSelection={permissions.can_delete && canManageStore}
						onSelectionChange={setSelectedIds}
						selectedIds={selectedIds}
						toolbarActions={
							permissions.can_create && canManageStore ? (
								<>
									<DarkTooltip title={t.magasin.importArticlesGuideEmail}>
										<IconButton
											size="small"
											color="default"
											disabled={sendGuideState.isLoading}
											onClick={handleSendImportGuide}
										>
											{sendGuideState.isLoading ? <CircularProgress size={20} /> : <EmailIcon />}
										</IconButton>
									</DarkTooltip>
									<DarkTooltip title={t.magasin.importArticles}>
										<IconButton
											size="small"
											color="default"
											disabled={importState.isLoading}
											onClick={() => fileInputRef.current?.click()}
										>
											{importState.isLoading ? <CircularProgress size={20} /> : <FileUploadIcon />}
										</IconButton>
									</DarkTooltip>
								</>
							) : undefined
						}
					/>
				</Box>
				{deleteTarget !== null && (
					<ActionModals
						title={t.magasin.deleteProductTitle}
						body={t.magasin.deleteProductBody}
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
							{
								text: t.common.delete,
								active: true,
								onClick: deleteHandler,
								icon: <DeleteIcon />,
								color: '#D32F2F',
							},
						]}
					/>
				)}
				{showBulkDeleteModal && (
					<ActionModals
						title={t.magasin.deleteProductsTitle(selectedIds.length)}
						body={t.magasin.deleteProductsBody(selectedIds.length)}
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
							{
								text: t.common.delete,
								active: true,
								onClick: bulkDeleteHandler,
								icon: <DeleteIcon />,
								color: '#D32F2F',
							},
						]}
					/>
				)}
			</Protected>
		</NavigationBar>
	);
};

export default CatalogClient;
