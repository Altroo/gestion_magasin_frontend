import { auth } from '@/auth';
import CashiersClient from '@/components/pages/magasin/pos/cashiers';
import { AUTH_LOGIN } from '@/utils/routes';
import { getServerTranslations } from '@/utils/serverTranslations';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

export const generateMetadata = async (): Promise<Metadata> => {
	const t = await getServerTranslations();
	return { title: t.magasin.cashiers };
};

const CashiersPage = async () => {
	const session = await auth();
	if (!session) redirect(AUTH_LOGIN);
	return <CashiersClient session={session} />;
};

export default CashiersPage;
