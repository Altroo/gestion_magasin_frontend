import { Workbook, type ImageRange } from 'exceljs';
import type { ExportTable } from './gridExport';

const thumbnailSize = 40;
const emuPerPixel = 9525;

function drawingAnchor(col: number, row: number, offset: number) {
	// ExcelJS accepts native anchor coordinates and materializes the Anchor on insertion.
	return {
		nativeCol: col,
		nativeRow: row,
		nativeColOff: offset * emuPerPixel,
		nativeRowOff: offset * emuPerPixel,
	} as ImageRange['tl'];
}

async function getThumbnail(url: string) {
	const img = new Image();
	img.crossOrigin = 'anonymous';
	const signal = AbortSignal.timeout(15_000);
	const load = new Promise<void>((resolve, reject) => {
		img.onload = () => resolve();
		img.onerror = reject;
		signal.addEventListener('abort', reject, { once: true });
	});
	img.src = url;
	try {
		await load;
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = thumbnailSize * 2;
		const context = canvas.getContext('2d');
		if (!context) return null;
		const scale = Math.min(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight);
		const width = img.naturalWidth * scale;
		const height = img.naturalHeight * scale;
		context.drawImage(img, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
		return canvas.toDataURL('image/png');
	} catch {
		return null;
	} finally {
		img.removeAttribute('src');
	}
}

async function photoData(url: string) {
	const image = await getThumbnail(url);
	if (image) return image;
	// The same Next.js optimizer used by article previews also serves allowlisted media without CORS.
	return getThumbnail('/_next/image?' + new URLSearchParams({ url, w: '96', q: '75' }));
}

export async function createGridExcel({ columns, rows }: ExportTable) {
	const workbook = new Workbook();
	const sheet = workbook.addWorksheet('Export', { views: [{ state: 'frozen', ySplit: 1 }] });
	sheet.columns = columns.map(({ title, image, width }) => ({
		header: title,
		width: image ? 10 : Math.max(title.length + 2, Math.min(68, Math.round(width / 7))),
		style: { alignment: { vertical: 'middle', wrapText: true } },
	}));
	const header = sheet.getRow(1);
	header.height = 26;
	header.font = { bold: true };
	header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0F0F0' } };

	const placements: { url: string; row: number; col: number }[] = [];
	for (const [index, values] of rows.entries()) {
		sheet.addRow(
			values.map((cell, col) => {
				if (!columns[col].image) return cell;
				if (typeof cell !== 'string' || !cell) return null;
				placements.push({ url: cell, row: index + 2, col });
				return null;
			}),
		);
	}
	const urls = [...new Set(placements.map(({ url }) => url))];
	const images = new Map<string, number>();
	for (let index = 0; index < urls.length; index += 8) {
		const batch = urls.slice(index, index + 8);
		const photos = await Promise.all(batch.map(photoData));
		for (const [position, base64] of photos.entries()) {
			if (base64) images.set(batch[position], workbook.addImage({ base64, extension: 'png' }));
		}
	}
	for (const { url, row, col } of placements) {
		const image = images.get(url);
		if (image === undefined) {
			sheet.getCell(row, col + 1).value = { text: url, hyperlink: url };
			continue;
		}
		sheet.getRow(row).height = 39;
		sheet.addImage(image, {
			tl: drawingAnchor(col, row - 1, 6),
			br: drawingAnchor(col, row - 1, thumbnailSize + 6),
			editAs: 'oneCell',
		});
	}
	return workbook.xlsx.writeBuffer();
}
