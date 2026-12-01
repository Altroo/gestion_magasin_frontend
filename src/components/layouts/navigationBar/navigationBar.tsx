'use client';

import ThemeToggle from '@/components/shared/themeToggle/themeToggle';
import { runWithCleanup } from '@/utils/runWithCleanup';
import { useEffect, useRef, useState, type MouseEvent, type ReactNode, type SyntheticEvent } from 'react';
import { styled } from '@mui/material/styles';
import { ThemeProvider } from '@/providers/scopedThemeProvider';
import MuiAppBar, { type AppBarProps as MuiAppBarProps } from '@mui/material/AppBar';
import {
	Accordion,
	AccordionDetails,
	AccordionSummary,
	Badge,
	Box,
	Button,
	Divider,
	Drawer,
	IconButton,
	List,
	ListItem,
	ListItemButton,
	ListItemIcon,
	ListItemText,
	ListItemIcon as MenuListItemIcon,
	ListItemText as MenuListItemText,
	Menu,
	MenuItem,
	Popover,
	Skeleton,
	Stack,
	Toolbar,
	Tooltip,
	Typography,
	useMediaQuery,
	useTheme,
} from '@mui/material';
import {
	DoneAll as DoneAllIcon,
	Close as CloseIcon,
	Domain as DomainIcon,
	ExpandMore as ExpandMoreIcon,
	InfoOutlined as InfoOutlinedIcon,
	Logout as LogoutIcon,
	Menu as MenuIcon,
	MoreVert as MoreVertIcon,
	Remove as MinimizeIcon,
	Notifications as NotificationsIcon,
	PendingActions as PendingActionsIcon,
	People as PeopleIcon,
	Person as PersonIcon,
	PointOfSale as PointOfSaleIcon,
	Settings as SettingsIcon,
	History as HistoryIcon,
	Storefront as StorefrontIcon,
} from '@mui/icons-material';
import { useAppDispatch, useAppSelector, useIsClient, useLanguage } from '@/utils/hooks';
import { getProfilState, getUnreadNotificationCount } from '@/store/selectors';
import { cookiesDeleter } from '@/utils/apiHelpers';
import LanguageSwitcher, { LanguageFlag } from '@/components/shared/languageSwitcher/languageSwitcher';
import type { TranslationDictionary } from '@/types/languageTypes';
import {
	AUTH_LOGIN,
	BACKEND_SITE_ADMIN,
	DASHBOARD_CASHIERS,
	DASHBOARD_ATTENDANCE,
	DASHBOARD_CATALOG,
	DASHBOARD_EDIT_PROFILE,
	DASHBOARD_EXPENSES,
	DASHBOARD_INVENTORY,
	DASHBOARD_NOTIFICATIONS,
	DASHBOARD_PASSWORD,
	DASHBOARD_POS,
	DASHBOARD_PROMOTIONS,
	DASHBOARD_PURCHASES,
	DASHBOARD_SALES,
	DASHBOARD_STOCK,
	DASHBOARD_STOCK_REQUESTS,
	DASHBOARD_STORE_STOCK,
	DASHBOARD_STOCK_TRANSFERS,
	DASHBOARD,
	DASHBOARD_CHANGELOG,
	SITE_ROOT,
	STORES_ADD,
	STORES_LIST,
	USERS_ADD,
	USERS_LIST,
} from '@/utils/routes';
import { signOut, useSession } from 'next-auth/react';
import { usePathname } from 'next/navigation';
import { navigationBarTheme } from '@/utils/themes';
import Image from 'next/image';
import Link from 'next/link';
import { Desktop, TabletAndMobile } from '@/utils/clientHelpers';
import ActionModals from '@/components/htmlElements/modals/actionModal/actionModals';
import {
	useGetNotificationsQuery,
	useGetUnreadNotificationCountQuery,
	useLazyGetNotificationsQuery,
	useMarkNotificationsReadMutation,
} from '@/store/services/notification';
import { useGetMyStoresQuery } from '@/store/services/magasin';
import { setUnreadCount } from '@/store/slices/notificationSlice';
import type { NotificationType } from '@/types/gestionMagasinTypes';
import { isVendeurOnly } from '@/utils/vendeurAccess';
import { isCaisseDeviceConfigured, requestCaisseWindowAction, type CaisseWindowAction } from '@/utils/customerDisplay';

type NavigationItem = {
	title: string;
	label: string;
	path: string;
};

type NavigationSection = {
	title: string;
	icon: ReactNode;
	items: NavigationItem[];
};

type NavigationMenu = Record<string, NavigationSection>;

const getNavigationMenu = (
	isStaff: boolean,
	pointageOnly: boolean,
	vendeurOnly: boolean,
	canManageMbrSouth: boolean,
	t: TranslationDictionary,
	isCashRegister: boolean,
): NavigationMenu => {
	if (pointageOnly) {
		return {
			pointage: {
				title: t.navigation.attendance,
				icon: <PendingActionsIcon />,
				items: [{ title: t.navigation.attendance, label: t.navigation.attendance, path: DASHBOARD_ATTENDANCE }],
			},
			parametres: {
				title: t.navigation.settings,
				icon: <SettingsIcon />,
				items: [
					{ title: t.navigation.myProfile, label: t.navigation.myProfile, path: DASHBOARD_EDIT_PROFILE },
					{ title: t.navigation.changePassword, label: t.navigation.changePassword, path: DASHBOARD_PASSWORD },
				],
			},
		};
	}
	if (vendeurOnly) {
		return {
			operations: {
				title: t.navigation.operations,
				icon: <PointOfSaleIcon />,
				items: [
					{ title: t.navigation.pos, label: t.navigation.pos, path: DASHBOARD_POS },
					...(isCashRegister ? [{ title: t.magasin.cashiers, label: t.magasin.cashiers, path: DASHBOARD_CASHIERS }] : []),
				],
			},
			...(!isCashRegister && {
				parametres: {
					title: t.navigation.settings,
					icon: <SettingsIcon />,
					items: [
						{ title: t.navigation.myProfile, label: t.navigation.myProfile, path: DASHBOARD_EDIT_PROFILE },
						{ title: t.navigation.changePassword, label: t.navigation.changePassword, path: DASHBOARD_PASSWORD },
					],
				},
			}),
		};
	}

	return {
		...(canManageMbrSouth && {
			mbrSouth: {
				title: t.navigation.mbrSouth,
				icon: <DomainIcon />,
				items: [
					{ title: t.navigation.dashboard, label: t.navigation.dashboard, path: DASHBOARD },
					{
						title: t.navigation.storeStockOverview,
						label: t.navigation.storeStockOverview,
						path: DASHBOARD_STORE_STOCK,
					},
					{ title: t.navigation.stockTransfers, label: t.navigation.stockTransfers, path: DASHBOARD_STOCK_TRANSFERS },
					{ title: t.navigation.catalog, label: t.navigation.catalog, path: DASHBOARD_CATALOG },
					{ title: t.navigation.stock, label: t.navigation.stock, path: DASHBOARD_STOCK },
					{ title: t.navigation.inventory, label: t.navigation.inventory, path: DASHBOARD_INVENTORY },
					{ title: t.navigation.purchases, label: t.navigation.purchases, path: DASHBOARD_PURCHASES },
					{ title: t.navigation.promotions, label: t.navigation.promotions, path: DASHBOARD_PROMOTIONS },
				],
			},
		}),
		operations: {
			title: t.navigation.operations,
			icon: <PointOfSaleIcon />,
			items: [
				{ title: t.navigation.pos, label: t.navigation.pos, path: DASHBOARD_POS },
				...(isStaff ? [{ title: t.magasin.cashiers, label: t.magasin.cashiers, path: DASHBOARD_CASHIERS }] : []),
				{ title: t.magasin.newStockRequest, label: t.magasin.newStockRequest, path: DASHBOARD_STOCK_REQUESTS },
				{ title: t.navigation.sales, label: t.navigation.sales, path: DASHBOARD_SALES },
				{ title: t.navigation.expenses, label: t.navigation.expenses, path: DASHBOARD_EXPENSES },
				{ title: t.navigation.attendance, label: t.navigation.attendance, path: DASHBOARD_ATTENDANCE },
			],
		},
		...(isStaff && {
			magasins: {
				title: t.navigation.stores,
				icon: <StorefrontIcon />,
				items: [
					{ title: t.navigation.storesList, label: t.navigation.storesList, path: STORES_LIST },
					{ title: t.navigation.newStore, label: t.navigation.newStore, path: STORES_ADD },
				],
			},
			utilisateurs: {
				title: t.navigation.users,
				icon: <PeopleIcon />,
				items: [
					{ title: t.navigation.usersList, label: t.navigation.usersList, path: USERS_LIST },
					{ title: t.navigation.newUser, label: t.navigation.newUser, path: USERS_ADD },
				],
			},
		}),
		parametres: {
			title: t.navigation.settings,
			icon: <SettingsIcon />,
			items: [
				{ title: t.navigation.myProfile, label: t.navigation.myProfile, path: DASHBOARD_EDIT_PROFILE },
				{ title: t.navigation.changePassword, label: t.navigation.changePassword, path: DASHBOARD_PASSWORD },
				{
					title: t.magasin.notificationPreferences,
					label: t.magasin.notificationPreferences,
					path: DASHBOARD_NOTIFICATIONS,
				},
			],
		},
	};
};

const drawerWidth = 240;

const Main = styled('main', { shouldForwardProp: (prop) => prop !== 'open' })<{
	open?: boolean;
}>(({ theme, open }) => ({
	flexGrow: 1,
	paddingTop: 0,
	overflow: 'hidden',
	transition: theme.transitions.create('margin', {
		easing: theme.transitions.easing.sharp,
		duration: theme.transitions.duration.leavingScreen,
	}),
	marginLeft: 0,
	paddingBottom: '5px',

	[theme.breakpoints.up('md')]: {
		marginLeft: open ? 0 : `-${drawerWidth}px`,
		transition: theme.transitions.create('margin', {
			easing: open ? theme.transitions.easing.easeOut : theme.transitions.easing.sharp,
			duration: open ? theme.transitions.duration.enteringScreen : theme.transitions.duration.leavingScreen,
		}),
	},
}));

interface AppBarProps extends MuiAppBarProps {
	open?: boolean;
}

const AppBar = styled(MuiAppBar, {
	shouldForwardProp: (prop) => prop !== 'open',
})<AppBarProps>(({ theme }) => ({
	transition: theme.transitions.create(['margin', 'width'], {
		easing: theme.transitions.easing.sharp,
		duration: theme.transitions.duration.leavingScreen,
	}),
	variants: [
		{
			props: ({ open }) => open,
			style: {
				width: `calc(100% - ${drawerWidth}px)`,
				marginLeft: `${drawerWidth}px`,
				transition: theme.transitions.create(['margin', 'width'], {
					easing: theme.transitions.easing.easeOut,
					duration: theme.transitions.duration.enteringScreen,
				}),
			},
		},
	],
}));

type Props = {
	title: string;
	children: ReactNode;
	compact?: boolean;
};

const NavigationBar = (props: Props) => {
	const theme = useTheme();
	const isMobile = useMediaQuery(theme.breakpoints.down('md'));
	const [drawerOpen, setOpen] = useState<boolean | null>(null);
	const open = drawerOpen ?? (!props.compact && !isMobile);
	const { data: session, status } = useSession();
	const isCashRegister = session?.user?.is_cash_register === true;
	const { avatar_cropped, first_name, last_name, gender, is_staff, pointage_only } = useAppSelector(getProfilState);
	const { t, language, setLanguage } = useLanguage();
	const { data: storeMemberships = [], isSuccess: storeMembershipsLoaded } = useGetMyStoresQuery(undefined, {
		skip: status !== 'authenticated' || is_staff || !!pointage_only,
	});
	const vendeurOnly = isCashRegister || (!is_staff && !pointage_only && (!storeMembershipsLoaded || isVendeurOnly(storeMemberships)));
	const canInstallPrinter = isCashRegister || is_staff || (storeMembershipsLoaded && vendeurOnly);
	const canManageMbrSouth = !!is_staff || storeMemberships.some(
		(membership) => membership.is_active && membership.store.is_active && membership.store.code === 'mbr-south' &&
			(membership.role.code === 'direction' || membership.role.code === 'responsable'),
	);
	const navigationMenu = getNavigationMenu(!!is_staff, !!pointage_only, vendeurOnly, canManageMbrSouth, t, isCashRegister);
	const dispatch = useAppDispatch();
	const moreVertRef = useRef<HTMLButtonElement>(null);
	const [mobileMenuAnchor, setMobileMenuAnchor] = useState<HTMLElement | null>(null);
	const unreadCount = useAppSelector(getUnreadNotificationCount);
	const skipNotifications = status !== 'authenticated' || !!pointage_only || vendeurOnly;
	const { data: unreadCountData } = useGetUnreadNotificationCountQuery(undefined, { skip: skipNotifications });
	const { data: firstPage } = useGetNotificationsQuery({ page: 1 }, { skip: skipNotifications });
	const [fetchNotifications] = useLazyGetNotificationsQuery();
	const [markRead] = useMarkNotificationsReadMutation();
	const [notifAnchor, setNotifAnchor] = useState<HTMLElement | null>(null);
	const [pagination, setPagination] = useState<{
		firstPage: typeof firstPage;
		results: NotificationType[];
		page: number;
		hasMore: boolean;
	} | null>(null);
	// A refreshed first page invalidates previously loaded pages.
	const currentPagination = pagination?.firstPage === firstPage ? pagination : null;
	const allNotifications = [...(firstPage?.results ?? []), ...(currentPagination?.results ?? [])];
	const notifPage = currentPagination?.page ?? 1;
	const hasMore = currentPagination?.hasMore ?? Boolean(firstPage?.next);
	const [loadingMore, setLoadingMore] = useState(false);
	const isClient = useIsClient();
	const caisseDeviceConfigured = isClient && isCaisseDeviceConfigured();
	const [windowActionPending, setWindowActionPending] = useState<CaisseWindowAction | null>(null);
	const [closeConfirmationOpen, setCloseConfirmationOpen] = useState(false);

	const loading = status === 'loading';

	useEffect(() => {
		if (unreadCountData?.count !== undefined) {
			dispatch(setUnreadCount(unreadCountData.count));
		}
	}, [unreadCountData, dispatch]);

	useEffect(() => {
		if (
			status === 'authenticated' &&
			!vendeurOnly &&
			typeof window !== 'undefined' &&
			'Notification' in window &&
			Notification.permission === 'default'
		) {
			void Notification.requestPermission();
		}
	}, [status, vendeurOnly]);

	const handleNotifOpen = (event: MouseEvent<HTMLElement>) => {
		setNotifAnchor(event.currentTarget);
	};

	const handleNotifClose = () => {
		setNotifAnchor(null);
	};

	const handleMarkAllRead = async () => {
		await markRead({});
		dispatch(setUnreadCount(0));
	};

	const handleLoadMore = async () => {
		const nextPage = notifPage + 1;
		setLoadingMore(true);
		await runWithCleanup(
			async () => {
				const result = await fetchNotifications({ page: nextPage }).unwrap();
				setPagination((current) => ({
					firstPage,
					results: [...(current && current.firstPage === firstPage ? current.results : []), ...result.results],
					page: nextPage,
					hasMore: result.next !== null,
				}));
			},
			() => {
				setLoadingMore(false);
			},
		);
	};

	const logOutHandler = async () => {
		await cookiesDeleter('/api/cookies', {
			pass_updated: true,
			new_email: true,
			code: true,
		});
		await signOut({ redirect: true, redirectTo: AUTH_LOGIN });
	};

	const handleDrawerToggle = () => {
		if (isMobile || props.compact) {
			setOpen(!open);
		}
	};

	const handleCaisseWindowAction = async (action: CaisseWindowAction) => {
		if (windowActionPending) return;
		setCloseConfirmationOpen(false);
		setWindowActionPending(action);
		await requestCaisseWindowAction(action);
		setWindowActionPending(null);
	};

	const pathname = usePathname();

	const [userExpanded, setUserExpanded] = useState<string | false>(false);

	const defaultExpanded: string | false = (() => {
		if (pathname === DASHBOARD_CHANGELOG.replace(/^https?:\/\/[^/]+/, '')) return false;
		const exactMatch = Object.entries(navigationMenu).find(([, section]) =>
			section.items.some((item) => {
				const normalizedPath = item.path.replace(/^https?:\/\/[^/]+/, '');
				return normalizedPath === pathname;
			}),
		);

		if (exactMatch) {
			return `panel-${exactMatch[0]}`;
		}

		let bestMatch: string | null = null;
		let longestMatchLength = 0;

		Object.entries(navigationMenu).forEach(([key, section]) => {
			section.items.forEach((item) => {
				const normalizedPath = item.path.replace(/^https?:\/\/[^/]+/, '');
				const pathSegments = normalizedPath.split('/').filter(Boolean);
				const currentSegments = pathname.split('/').filter(Boolean);

				let matchCount = 0;
				for (let i = 0; i < Math.min(pathSegments.length, currentSegments.length); i++) {
					if (pathSegments[i] === currentSegments[i]) {
						matchCount++;
					} else {
						break;
					}
				}

				if (matchCount > longestMatchLength && matchCount > 0) {
					longestMatchLength = matchCount;
					bestMatch = key;
				}
			});
		});

		return bestMatch ? `panel-${bestMatch}` : false;
	})();

	const expanded = userExpanded !== false ? userExpanded : defaultExpanded;

	const normalizePath = (url: string) => {
		try {
			return new URL(url, SITE_ROOT).pathname;
		} catch {
			return url;
		}
	};

	const handleChange = (panel: string) => (_event: SyntheticEvent, isExpanded: boolean) => {
		setUserExpanded(isExpanded ? panel : false);
	};

	return (
		<ThemeProvider theme={navigationBarTheme()}>
			<Box sx={{ display: 'flex' }}>
				<AppBar position="fixed" open={open}>
					<Toolbar>
						<Stack
							direction="row"
							sx={{
								justifyContent: 'space-between',
								alignItems: 'center',
								width: '100%',
							}}
						>
							<Stack
								direction="row"
								spacing={1}
								sx={{
									alignItems: 'center',
								}}
							>
								{(isMobile || props.compact) && (
									<IconButton
										color="inherit"
										aria-label={t.accessibility.toggleDrawer}
										onClick={handleDrawerToggle}
										size="small"
									>
										<MenuIcon />
									</IconButton>
								)}
								<Typography variant="h6" noWrap component="div">
									{props.title}
								</Typography>
							</Stack>
							<Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>
								<ThemeToggle />
								{!loading && session && (
									<>
										<Desktop>
											{canInstallPrinter && (
												<Tooltip describeChild title={t.magasin.installPosPrinterHelp}>
													<IconButton
														component="a"
														href="/downloads/Installer-Caisse.cmd"
														download
														color="inherit"
														aria-label={t.magasin.installPosPrinter}
														sx={{ width: 44, height: 44 }}
													>
														<InfoOutlinedIcon />
													</IconButton>
												</Tooltip>
											)}
											{!pointage_only && !vendeurOnly && (
												<IconButton color="inherit" onClick={handleNotifOpen} aria-label={t.navigation.notifications}>
													<Badge badgeContent={unreadCount} color="primary" max={99}>
														<NotificationsIcon />
													</Badge>
												</IconButton>
											)}
											<LanguageSwitcher />
											{!isCashRegister && <Button variant="text" color="inherit" href={DASHBOARD_EDIT_PROFILE} startIcon={<PersonIcon />}>
												{t.navigation.myProfile}
											</Button>}
											{is_staff && (
												<Button
													variant="text"
													color="inherit"
													href={BACKEND_SITE_ADMIN}
													target="_blank"
													rel="noopener"
													endIcon={<DomainIcon />}
												>
													{t.navigation.administration}
												</Button>
											)}
											<Button variant="text" color="inherit" endIcon={<LogoutIcon />} onClick={logOutHandler}>
												{t.navigation.logout}
											</Button>
										</Desktop>
										<TabletAndMobile>
											<IconButton
												ref={moreVertRef}
												color="inherit"
												aria-label={t.accessibility.moreActions}
												onClick={(e) => setMobileMenuAnchor(e.currentTarget)}
											>
												<MoreVertIcon />
											</IconButton>
											<Menu
												anchorEl={mobileMenuAnchor}
												open={Boolean(mobileMenuAnchor)}
												onClose={() => setMobileMenuAnchor(null)}
												anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
												transformOrigin={{ vertical: 'top', horizontal: 'right' }}
											>
												{canInstallPrinter && (
													<MenuItem
														component="a"
														href="/downloads/Installer-Caisse.cmd"
														download
														onClick={() => setMobileMenuAnchor(null)}
													>
														<MenuListItemIcon>
															<InfoOutlinedIcon fontSize="small" />
														</MenuListItemIcon>
														<MenuListItemText>{t.magasin.installPosPrinter}</MenuListItemText>
													</MenuItem>
												)}
												{!pointage_only && !vendeurOnly && (
													<MenuItem
														onClick={() => {
															setMobileMenuAnchor(null);
															setNotifAnchor(moreVertRef.current);
														}}
													>
														<MenuListItemIcon>
															<Badge badgeContent={unreadCount} color="primary" max={99}>
																<NotificationsIcon fontSize="small" />
															</Badge>
														</MenuListItemIcon>
														<MenuListItemText>{t.navigation.notifications}</MenuListItemText>
													</MenuItem>
												)}
												<MenuItem
													onClick={() => {
														setLanguage(language === 'fr' ? 'en' : 'fr');
														setMobileMenuAnchor(null);
													}}
												>
													<MenuListItemIcon>
														<LanguageFlag language={language === 'fr' ? 'en' : 'fr'} />
													</MenuListItemIcon>
													<MenuListItemText>{language === 'fr' ? 'English' : 'Français'}</MenuListItemText>
												</MenuItem>
												{!isCashRegister && <MenuItem
													component={Link}
													href={DASHBOARD_EDIT_PROFILE}
													onClick={() => setMobileMenuAnchor(null)}
												>
													<MenuListItemIcon>
														<PersonIcon fontSize="small" />
													</MenuListItemIcon>
													<MenuListItemText>{t.navigation.myProfile}</MenuListItemText>
												</MenuItem>}
												{is_staff && (
													<MenuItem
														component="a"
														href={BACKEND_SITE_ADMIN}
														target="_blank"
														rel="noopener"
														onClick={() => setMobileMenuAnchor(null)}
													>
														<MenuListItemIcon>
															<DomainIcon fontSize="small" />
														</MenuListItemIcon>
														<MenuListItemText>{t.navigation.administration}</MenuListItemText>
													</MenuItem>
												)}
												<MenuItem
													onClick={() => {
														setMobileMenuAnchor(null);
														void logOutHandler();
													}}
												>
													<MenuListItemIcon>
														<LogoutIcon fontSize="small" />
													</MenuListItemIcon>
													<MenuListItemText>{t.navigation.logout}</MenuListItemText>
												</MenuItem>
											</Menu>
										</TabletAndMobile>
										{caisseDeviceConfigured && (
											<Stack direction="row" spacing={0}>
												<Tooltip describeChild title={t.magasin.minimizeCaisse}>
													<IconButton
														color="inherit"
														aria-label={t.magasin.minimizeCaisse}
														disabled={windowActionPending !== null}
														onClick={() => void handleCaisseWindowAction('minimize')}
														sx={{ width: 48, height: 44, borderRadius: 0 }}
													>
														<MinimizeIcon />
													</IconButton>
												</Tooltip>
												<Tooltip describeChild title={t.magasin.closeCaisse}>
													<IconButton
														color="inherit"
														aria-label={t.magasin.closeCaisse}
														disabled={windowActionPending !== null}
														onClick={() => setCloseConfirmationOpen(true)}
														sx={{
															width: 48,
															height: 44,
															borderRadius: 0,
															'&:hover': { backgroundColor: 'error.main' },
														}}
													>
														<CloseIcon />
													</IconButton>
												</Tooltip>
											</Stack>
										)}
									</>
								)}
							</Stack>
						</Stack>
					</Toolbar>
				</AppBar>
				<Drawer
					sx={{
						width: drawerWidth,
						flexShrink: 0,
						'& .MuiDrawer-paper': {
							width: drawerWidth,
							boxSizing: 'border-box',
						},
					}}
					variant={isMobile ? 'temporary' : 'persistent'}
					anchor="left"
					open={open}
					onClose={handleDrawerToggle}
				>
					<Divider />
					<Box
						sx={{
							display: 'flex',
							flexDirection: 'row',
							alignItems: 'center',
							py: 3,
							px: 2,
							gap: 2,
						}}
					>
						{!avatar_cropped ? (
							<Skeleton variant="circular" width={80} height={80} />
						) : (
							<Box sx={{ width: 80, height: 80, borderRadius: '50%', overflow: 'hidden' }}>
								<Image
									src={avatar_cropped as string}
									alt={`${first_name} ${last_name}`}
									width={80}
									height={80}
									loading="eager"
									style={{ objectFit: 'contain' }}
								/>
							</Box>
						)}
						<Box sx={{ display: 'flex', flexDirection: 'column' }}>
							<Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
								{gender === 'Homme'
									? t.navigation.welcomeMale
									: gender === 'Femme'
										? t.navigation.welcomeFemale
										: t.navigation.welcomeNeutral}
							</Typography>
							<Typography variant="body2" sx={{ color: 'text.secondary' }}>
								{first_name} {last_name}
							</Typography>
						</Box>
					</Box>
					<Divider />
					<List sx={{ p: 0 }}>
						{Object.entries(navigationMenu).map(([key, section]) => (
							<Box key={key} sx={{ display: 'block' }}>
								<Accordion
									expanded={expanded === `panel-${key}`}
									onChange={handleChange(`panel-${key}`)}
									disableGutters
									elevation={0}
									sx={{
										backgroundColor: 'transparent !important',
										boxShadow: 'none !important',
										'&:before': { display: 'none' },
										margin: '0 !important',
									}}
								>
									<Tooltip title={section.title} placement="right" disableHoverListener={open}>
										<AccordionSummary
											expandIcon={open ? <ExpandMoreIcon /> : null}
											sx={[
												{
													minHeight: 48,
													margin: '0 !important',
													px: 2.5,
													'& .MuiAccordionSummary-content': {
														margin: '0 !important',
														display: 'flex',
														alignItems: 'center',
													},
												},
												open ? { justifyContent: 'initial' } : { justifyContent: 'center', px: 2.5 },
											]}
										>
											<Box sx={{ display: 'flex', alignItems: 'center', width: '100%' }}>
												<ListItemIcon
													sx={[{ minWidth: 0, justifyContent: 'center' }, open ? { mr: 3 } : { mr: 'auto' }]}
												>
													{section.icon}
												</ListItemIcon>
												<ListItemText primary={section.title} sx={[open ? { opacity: 1 } : { opacity: 0 }]} />
											</Box>
										</AccordionSummary>
									</Tooltip>
									<AccordionDetails sx={{ p: 0, display: open ? 'block' : 'none' }}>
										{section.items.map((item, idx) => (
											<ListItem key={idx} disablePadding>
												<Link href={item.path} style={{ textDecoration: 'none', color: 'inherit', width: '100%' }}>
													<ListItemButton
														selected={normalizePath(item.path) === pathname}
														sx={{
															pl: open ? 9 : 2,
															minHeight: 48,
															backgroundColor:
																normalizePath(item.path) === pathname ? 'var(--app-selected, #F0F0F0)' : 'transparent',
															'&.Mui-selected': {
																backgroundColor: 'var(--app-hover, #E0E0E0)',
																fontWeight: 600,
															},
														}}
													>
														<ListItemText primary={item.label} />
													</ListItemButton>
												</Link>
											</ListItem>
										))}
									</AccordionDetails>
								</Accordion>
							</Box>
						))}
						<ListItem disablePadding>
							<ListItemButton
								component={Link}
								href={DASHBOARD_CHANGELOG}
								selected={normalizePath(DASHBOARD_CHANGELOG) === pathname}
								aria-current={normalizePath(DASHBOARD_CHANGELOG) === pathname ? 'page' : undefined}
								onClick={() => {
									if (isMobile) setOpen(false);
								}}
								sx={{ minHeight: 48, px: 2.5 }}
							>
								<ListItemIcon sx={{ minWidth: 0, mr: 3, justifyContent: 'center' }}>
									<HistoryIcon />
								</ListItemIcon>
								<ListItemText primary={t.navigation.changelog} />
							</ListItemButton>
						</ListItem>
					</List>
				</Drawer>
				<Main open={open}>
					<Toolbar />
					{props.children}
				</Main>
			</Box>
			<Popover
				open={Boolean(notifAnchor)}
				anchorEl={notifAnchor}
				onClose={handleNotifClose}
				anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
				transformOrigin={{ vertical: 'top', horizontal: 'right' }}
				slotProps={{ paper: { sx: { width: 360, maxHeight: 420 } } }}
			>
				<Stack
					direction="row"
					sx={{
						justifyContent: 'space-between',
						alignItems: 'center',
						px: 2,
						py: 1.5,
					}}
				>
					<Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
						{t.navigation.notifications}
					</Typography>
					{unreadCount > 0 && (
						<Tooltip title={t.magasin.markAllRead}>
							<IconButton size="small" onClick={handleMarkAllRead}>
								<DoneAllIcon fontSize="small" />
							</IconButton>
						</Tooltip>
					)}
				</Stack>
				<Divider />
				<Box sx={{ maxHeight: 340, overflow: 'auto' }}>
					{allNotifications.length > 0 ? (
						<>
							{allNotifications.map((notification) => (
								<Box
									key={notification.id}
									sx={{
										px: 2,
										py: 1.5,
										display: 'flex',
										alignItems: 'flex-start',
										gap: 1.5,
										backgroundColor: notification.is_read ? 'transparent' : 'action.hover',
										borderBottom: '1px solid',
										borderColor: 'divider',
									}}
								>
									<Box sx={{ minWidth: 0, flex: 1 }}>
										<Typography variant="body2" noWrap sx={{ fontWeight: notification.is_read ? 400 : 600 }}>
											{notification.title}
										</Typography>
										<Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', lineHeight: 1.4 }}>
											{notification.message}
										</Typography>
										<Typography variant="caption" sx={{ color: 'text.disabled', display: 'block', mt: 0.5 }}>
											{new Date(notification.date_created).toLocaleDateString()}
										</Typography>
									</Box>
								</Box>
							))}
							{hasMore && (
								<Box sx={{ p: 1.5, textAlign: 'center' }}>
									<Button size="small" onClick={handleLoadMore} disabled={loadingMore}>
										{loadingMore ? t.common.loading : t.common.display}
									</Button>
								</Box>
							)}
						</>
					) : (
						<Box sx={{ p: 3, textAlign: 'center' }}>
							<Typography variant="body2" sx={{ color: 'text.secondary' }}>
								{t.magasin.noRows}
							</Typography>
						</Box>
					)}
				</Box>
			</Popover>
			{closeConfirmationOpen && (
				<ActionModals
					title={t.magasin.closeCaisse}
					body={t.magasin.closeCaisseConfirm}
					titleIcon={<CloseIcon />}
					titleIconColor="#D32F2F"
					onClose={() => {
						if (!windowActionPending) setCloseConfirmationOpen(false);
					}}
					actions={[
						{
							text: t.common.cancel,
							active: false,
							onClick: () => setCloseConfirmationOpen(false),
							color: '#6B6B6B',
							disabled: windowActionPending !== null,
						},
						{
							text: t.common.close,
							active: true,
							onClick: () => void handleCaisseWindowAction('close'),
							icon: <CloseIcon />,
							color: '#D32F2F',
							disabled: windowActionPending !== null,
						},
					]}
				/>
			)}
		</ThemeProvider>
	);
};

export default NavigationBar;
