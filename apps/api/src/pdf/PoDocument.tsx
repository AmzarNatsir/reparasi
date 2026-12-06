import { Document, Page, Text, View, renderToBuffer } from '@react-pdf/renderer';
import { formatDateId, formatRupiah, type PoDetail } from '@reparasi/shared';
import { COMPANY } from './company';
import { Cell, Kop, PrintedNote, idNumber, meaningful, s } from './common';

// Cetak PO A4 (FR-PO-06). Isi mengikuti resources/views/po/print.blade.php: kop, nomor & tanggal PO,
// supplier, keterangan, tabel barang, total. Logo dari apps/api/assets/logo.jpg (tanpa file: kop teks).

const W = { no: '6%', kode: '13%', nama: '35%', qty: '8%', satuan: '10%', harga: '14%', sub: '14%' } as const;

export function PoDocument({ po, printedAt }: { po: PoDetail; printedAt: string }) {
  return (
    <Document title={`Purchase Order ${po.poNumber}`} author={COMPANY.name}>
      <Page size="A4" style={s.page}>
        <Kop title="PURCHASE ORDER" />

        <Text style={s.title}>
          #{po.poNumber} | {formatDateId(po.poDate)}
        </Text>
        <Text style={s.muted}>
          Tanggal kirim: {po.poDeliveryDate ? formatDateId(po.poDeliveryDate) : '-'} · Status: {po.status}
        </Text>

        <View style={s.meta}>
          <View style={s.col}>
            <Text style={s.label}>Supplier :</Text>
            <Text>{po.supplier.name ?? '-'}</Text>
            {meaningful([po.supplier.address, po.supplier.email, po.supplier.phone]).map((v) => (
              <Text key={v}>{v}</Text>
            ))}
          </View>
          <View style={s.col}>
            <Text style={s.label}>Keterangan :</Text>
            <Text>{po.poRemark ?? '-'}</Text>
          </View>
        </View>
        <View style={s.rule} />

        <Text style={s.sectionTitle}>Daftar Pemesanan Barang</Text>
        <View style={s.table}>
          <View style={[s.tr, s.th, { borderTopWidth: 0 }]} fixed>
            <Cell w={W.no} first style={s.center}>
              No
            </Cell>
            <Cell w={W.kode}>Kode</Cell>
            <Cell w={W.nama}>Nama Barang</Cell>
            <Cell w={W.qty} style={s.right}>
              Qty
            </Cell>
            <Cell w={W.satuan}>Satuan</Cell>
            <Cell w={W.harga} style={s.right}>
              Harga
            </Cell>
            <Cell w={W.sub} style={s.right}>
              Sub Total
            </Cell>
          </View>
          {po.items.length === 0 ? (
            <View style={s.tr}>
              <Cell w="100%" first style={s.center}>
                Belum ada item
              </Cell>
            </View>
          ) : (
            po.items.map((it, i) => (
              <View key={it.id} style={s.tr} wrap={false}>
                <Cell w={W.no} first style={s.center}>
                  {i + 1}
                </Cell>
                <Cell w={W.kode}>{it.oidPart ?? '-'}</Cell>
                <Cell w={W.nama}>{it.partName ?? '-'}</Cell>
                <Cell w={W.qty} style={s.right}>
                  {idNumber.format(it.qty)}
                </Cell>
                <Cell w={W.satuan}>{it.satuan ?? '-'}</Cell>
                <Cell w={W.harga} style={s.right}>
                  {formatRupiah(it.hargaSatuan)}
                </Cell>
                <Cell w={W.sub} style={s.right}>
                  {formatRupiah(it.subTotal)}
                </Cell>
              </View>
            ))
          )}
          <View style={s.tr} wrap={false}>
            <Cell w="86%" first style={{ ...s.right, ...s.bold }}>
              Total
            </Cell>
            <Cell w={W.sub} style={{ ...s.right, ...s.bold }}>
              {formatRupiah(po.poTotal)}
            </Cell>
          </View>
        </View>

        <View style={s.footer} wrap={false}>
          <View style={s.sign}>
            <Text>Dipesan oleh,</Text>
            <View style={s.signSpace} />
            <Text>( {po.createdBy ?? '....................'} )</Text>
          </View>
          <View style={s.sign}>
            <Text>Supplier,</Text>
            <View style={s.signSpace} />
            <Text>( {po.supplier.name ?? '....................'} )</Text>
          </View>
        </View>

        <PrintedNote printedAt={printedAt} docNo={po.poNumber} />
      </Page>
    </Document>
  );
}

export function renderPoPdf(po: PoDetail, printedAt: string): Promise<Buffer> {
  return renderToBuffer(<PoDocument po={po} printedAt={printedAt} />);
}
