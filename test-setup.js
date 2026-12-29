/// <reference lib="dom" />

import '@vanilla-bean/components/test-setup.js';

import { afterEach } from 'bun:test';

// Every test file shares one browser storage, and runs in whatever order the machine lists them: a seat one leaves is
// another's
afterEach(() => localStorage.clear());
