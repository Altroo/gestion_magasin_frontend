import { createGridCsv } from './gridExport';

describe('grid CSV export', () => {
	it('keeps displayed text, accents, references, photo URLs, and delimiters intact', () => {
		const columns = [
			{ title: 'Photo', image: true, width: 60 },
			{ title: 'Référence', image: false, width: 90 },
			{ title: 'Disponibilité', image: false, width: 140 },
			{ title: 'Désignation', image: false, width: 120 },
		];
		expect(
			createGridCsv({
				columns,
				rows: [
					['https://example.test/media/article.webp', '0012', 'À approvisionner', 'Robinet "doré"; ½ po\nAvec bonde'],
				],
			}),
		).toBe(
			'\uFEFF"Photo";"Référence";"Disponibilité";"Désignation"\r\n"https://example.test/media/article.webp";"0012";"À approvisionner";"Robinet ""doré""; ½ po\nAvec bonde"',
		);
	});

	it('escapes spreadsheet formulas and preserves signed stock quantities and dashes', () => {
		expect(
			createGridCsv({
				columns: [{ title: 'Valeur', image: false, width: 70 }],
				rows: [[' =1+1'], ['+3,000'], ['-6\u202f500,000'], ['-'], [0]],
			}),
		).toBe('\uFEFF"Valeur"\r\n"\' =1+1"\r\n"+3,000"\r\n"-6\u202f500,000"\r\n"-"\r\n"0"');
	});

	it('preserves signed amounts and percentages and escapes formula-like extensions', () => {
		expect(
			createGridCsv({
				columns: [{ title: 'Montant', image: false, width: 100 }],
				rows: [['-6\u202f500,00 MAD'], ['+12,50 Dhs'], ['-1,250.50 EUR'], ['-12.50%'], ['-12 dispo.'], ['-12,50 MAD+2'], ['-12,50 MAD\t']],
			}),
		).toBe('\uFEFF"Montant"\r\n"-6\u202f500,00 MAD"\r\n"+12,50 Dhs"\r\n"-1,250.50 EUR"\r\n"-12.50%"\r\n"-12 dispo."\r\n"\'-12,50 MAD+2"\r\n"\'-12,50 MAD\t"');
	});
});
