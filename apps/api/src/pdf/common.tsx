import type { ReactNode } from 'react';
import { Image, StyleSheet, Text, View } from '@react-pdf/renderer';
import { COMPANY, COMPANY_LOGO } from './company';

// Bagian bersama dokumen cetak A4 (PO, nota service): gaya, kop, sel tabel, catatan cetak.

/** Satu objek style react-pdf. */
export type Style = Parameters<typeof StyleSheet.create>[0][string];

export const idNumber = new Intl.NumberFormat('id-ID');

export const s = StyleSheet.create({
  page: { paddingVertical: 36, paddingHorizontal: 42, fontSize: 9.5, fontFamily: 'Helvetica', color: '#111' },
  kop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  company: { fontSize: 15, fontFamily: 'Helvetica-Bold' },
  logo: { width: 150, height: 50, objectFit: 'contain', marginBottom: 4 },
  muted: { color: '#555' },
  rule: { borderBottomWidth: 1.2, borderBottomColor: '#111', marginVertical: 10 },
  title: { fontSize: 13, fontFamily: 'Helvetica-Bold', marginBottom: 2 },
  meta: { flexDirection: 'row', gap: 24, marginTop: 8 },
  col: { flex: 1 },
  label: { fontFamily: 'Helvetica-Bold', marginBottom: 3 },
  sectionTitle: { textAlign: 'center', fontSize: 11, fontFamily: 'Helvetica-Bold', marginBottom: 6 },
  table: { borderWidth: 0.8, borderColor: '#111' },
  tr: { flexDirection: 'row', borderTopWidth: 0.8, borderTopColor: '#111' },
  th: { fontFamily: 'Helvetica-Bold', backgroundColor: '#eee' },
  td: { paddingVertical: 4, paddingHorizontal: 5, borderLeftWidth: 0.8, borderLeftColor: '#111' },
  first: { borderLeftWidth: 0 },
  right: { textAlign: 'right' },
  center: { textAlign: 'center' },
  bold: { fontFamily: 'Helvetica-Bold' },
  footer: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 36 },
  sign: { width: 170, textAlign: 'center' },
  signSpace: { height: 56 },
  printed: { position: 'absolute', bottom: 18, left: 42, right: 42, fontSize: 7.5, color: '#777' },
});

export function Cell({
  w,
  style,
  first,
  children,
}: {
  w: string;
  style?: Style;
  first?: boolean;
  children?: ReactNode;
}) {
  return <Text style={{ ...s.td, width: w, ...(first ? s.first : {}), ...style }}>{children}</Text>;
}

/** Kop: logo (atau nama) + alamat di kiri, judul dokumen di kanan, garis bawah. */
export function Kop({ title }: { title: string }) {
  return (
    <>
      <View style={s.kop}>
        <View>
          {COMPANY_LOGO ? (
            <Image style={s.logo} src={{ data: COMPANY_LOGO, format: 'jpg' }} />
          ) : (
            <Text style={s.company}>{COMPANY.name}</Text>
          )}
          <Text style={s.muted}>{COMPANY.address}</Text>
        </View>
        <Text style={[s.title, { marginBottom: 0 }]}>{title}</Text>
      </View>
      <View style={s.rule} />
    </>
  );
}

/** Baris kecil di bawah setiap halaman: waktu cetak, nomor dokumen, halaman. */
export function PrintedNote({ printedAt, docNo }: { printedAt: string; docNo: string }) {
  return (
    <Text
      style={s.printed}
      fixed
      render={({ pageNumber, totalPages }) =>
        `Dicetak ${printedAt} · ${docNo} · Halaman ${pageNumber} dari ${totalPages}`
      }
    />
  );
}

/** Teks kontak yang berarti saja (data lama banyak berisi "-"). */
export const meaningful = (values: Array<string | null | undefined>) =>
  values.filter((v): v is string => !!v && v.trim() !== '' && v.trim() !== '-');
