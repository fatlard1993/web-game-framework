import { afterEach, beforeEach, expect, test } from 'bun:test';

import { createInput, inputBlocked } from './input.js';

let input;

// A dialog another test file left open, or only just closed, would have the controls hear nothing
beforeEach(async () => {
	document.body.innerHTML = '';
	while (inputBlocked()) await Bun.sleep(10);
});

afterEach(() => {
	input?.destroy();
	document.body.innerHTML = '';
});

const key = (type, keyName, target = window) =>
	target.dispatchEvent(new KeyboardEvent(type, { key: keyName, bubbles: true }));

test('arrow keys and WASD both move, diagonals as long as straight lines, and space is the action', () => {
	const pressed = [];

	input = createInput({ onPress: name => pressed.push(name) });
	key('keydown', 'w');
	key('keydown', 'ArrowRight');

	const { x, y } = input.direction();

	expect(x).toBeCloseTo(Math.SQRT1_2);
	expect(y).toBeCloseTo(-Math.SQRT1_2);
	key('keydown', ' ');
	key('keydown', ' ');
	expect(pressed).toEqual(['up', 'right', 'action']);
	key('keyup', 'w');
	expect(input.held('up')).toBe(false);
	expect(input.direction()).toEqual({ x: 1, y: 0 });
});

test('nothing stays held when the window loses focus', () => {
	input = createInput();
	key('keydown', 'a');
	window.dispatchEvent(new Event('blur'));
	expect(input.held('left')).toBe(false);
});

test("keys typed into a field, or while a dialog is open, are not the game's", () => {
	input = createInput();

	const field = document.createElement('input');

	document.body.append(field);
	key('keydown', 'd', field);
	expect(input.held('right')).toBe(false);

	const dialog = document.createElement('dialog');

	dialog.setAttribute('open', '');
	document.body.append(dialog);
	key('keydown', 'd');
	expect(input.held('right')).toBe(false);
});

test('an on-screen button holds its control while pressed, and lets it go however the press ends', () => {
	input = createInput();

	const button = document.createElement('button');

	document.body.append(button);
	input.hold(button, 'left');
	button.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1 }));
	expect(input.held('left')).toBe(true);
	button.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1 }));
	expect(input.held('left')).toBe(false);
});

test('the controls hear nothing while a dialog is open, nor just after one closes, nor while typing', async () => {
	const dialog = document.createElement('dialog');

	document.body.append(dialog);
	dialog.setAttribute('open', '');
	expect(inputBlocked()).toBe(true);

	dialog.removeAttribute('open');
	dialog.dispatchEvent(new Event('close'));
	expect(inputBlocked()).toBe(true);
	await Bun.sleep(200);
	expect(inputBlocked()).toBe(false);
	expect(inputBlocked({ target: document.createElement('input') })).toBe(true);
	dialog.remove();
});
