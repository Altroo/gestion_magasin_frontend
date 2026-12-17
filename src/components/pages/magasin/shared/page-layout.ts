import type { SxProps, Theme } from '@mui/material/styles';

export const magasinPageContainerSx: SxProps<Theme> = {
	px: 0,
	pt: 0,
	pb: { xs: 2, md: 3 },
};

export const magasinPageContentSx: SxProps<Theme> = {
	px: { xs: 2, md: 3 },
	pt: { xs: 1.5, md: 2 },
};

export const magasinListPageSx: SxProps<Theme> = {
	...magasinPageContainerSx,
	...magasinPageContentSx,
	display: 'flex',
	flexDirection: 'column',
	gap: { xs: 2, md: 3 },
	minWidth: 0,
};
