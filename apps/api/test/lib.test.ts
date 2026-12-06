import { describe, expect, it } from 'vitest';
import { createIdCipher } from '../src/lib/idCipher';
import { formatCode } from '../src/lib/numbering';
import { nowWita } from '../src/lib/time';
import { likeContains } from '../src/lib/listQuery';
import vectors from './fixtures/id-cipher-vectors.json';

describe('idCipher: kompatibel dengan Converts::encrypt_decrypt (B9)', () => {
  // Vector dihasilkan oleh PHP (replika yang sudah dibuktikan identik dengan kode asli).
  const cipher = createIdCipher(vectors.secret, vectors.iv);

  it.each(vectors.cases)('encrypt($plain) sama dengan PHP', ({ plain, encrypted }) => {
    expect(cipher.encrypt(plain)).toBe(encrypted);
  });

  it.each(vectors.cases)('decrypt token PHP -> $plain', ({ plain, encrypted }) => {
    expect(cipher.decrypt(encrypted)).toBe(plain);
  });

  it('token rusak/asing -> null, bukan error', () => {
    expect(cipher.decrypt('bukan-token')).toBeNull();
    expect(cipher.decryptId(cipher.encrypt('PO-001'))).toBeNull();
    expect(cipher.decryptId(cipher.encrypt('0'))).toBeNull();
    expect(cipher.decryptId(cipher.encrypt(42))).toBe(42);
  });
});

describe('formatCode', () => {
  it.each([
    ['BR-', 1, 'BR-001'],
    ['INV-', 999, 'INV-999'],
    ['INV-', 1001, 'INV-1001'],
  ])('%s%s -> %s', (prefix, n, expected) => {
    expect(formatCode(prefix, n)).toBe(expected);
  });
});

describe('nowWita (perbaikan B2)', () => {
  it('format Y-m-d H:i:s di WITA (UTC+8)', () => {
    expect(nowWita(new Date('2026-01-02T00:00:05Z'))).toBe('2026-01-02 08:00:05');
    expect(nowWita(new Date('2026-12-31T16:30:59Z'))).toBe('2027-01-01 00:30:59');
  });
});

describe('likeContains', () => {
  it('escape wildcard', () => {
    expect(likeContains('50%_a\\b')).toBe('%50\\%\\_a\\\\b%');
  });
});
