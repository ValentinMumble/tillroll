import {describe, expect, it} from 'vitest';
import {keyboardHeight} from './keyboard';

describe('keyboardHeight', () => {
  it('is what the keyboard covers of the page', () => {
    expect(keyboardHeight(874, {height: 490, offsetTop: 0, scale: 1})).toBe(384);
  });

  it('counts what the phone already moved up to show the field', () => {
    expect(keyboardHeight(874, {height: 490, offsetTop: 100, scale: 1})).toBe(284);
  });

  it('is none with the keyboard away, a browser bar showing or a leftover offset', () => {
    expect(keyboardHeight(874, {height: 874, offsetTop: 0, scale: 1})).toBe(0);
    expect(keyboardHeight(874, {height: 790, offsetTop: 0, scale: 1})).toBe(0);
    expect(keyboardHeight(874, {height: 874, offsetTop: 24, scale: 1})).toBe(0);
  });

  it('is none while the page is zoomed in', () => {
    expect(keyboardHeight(874, {height: 437, offsetTop: 0, scale: 2})).toBe(0);
  });
});
