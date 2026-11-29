import QRCode from './QRCode.js';

describe('QRCode', () => {
	test('is a canvas that keeps what it encodes', () => {
		const code = new QRCode({ src: 'https://example.com/join/abc', appendTo: container });

		expect(code.elem.tagName).toBe('CANVAS');
		expect(code.options.src).toBe('https://example.com/join/abc');

		code.destroy();
	});

	test('a new address is drawn as it is given', () => {
		const code = new QRCode({ src: 'http://localhost/#/join/abc', appendTo: container });
		const drawn = [];

		code.draw = () => drawn.push(code.options.src);
		code.options.src = 'http://192.168.1.20:3000/#/join/abc';

		expect(drawn).toEqual(['http://192.168.1.20:3000/#/join/abc']);
		code.destroy();
	});
});
