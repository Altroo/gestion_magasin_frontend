import { PdfPreviewProvider } from '@/providers/pdfPreviewProvider';
import { Suspense, type ReactNode } from 'react';
import { ChatAIAssistant } from '@/components/chat-ai/ChatAIAssistant';
import PdfProgress from '@/components/shared/pdfProgress/pdfProgress';
import AppUpdate from '@/components/shared/appUpdate/appUpdate';

const DashboardLayout = ({ children }: { children: ReactNode }) => {
	return (
		<section>
			<AppUpdate />
			<PdfProgress />
			<PdfPreviewProvider>{children}</PdfPreviewProvider>
			<Suspense fallback={null}>
				<ChatAIAssistant />
			</Suspense>
		</section>
	);
};

export default DashboardLayout;
