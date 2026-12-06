import { Document, Page, Text, View, renderToBuffer } from '@react-pdf/renderer';
import { formatDateId, formatRupiah, type ServiceDetail } from '@reparasi/shared';
import { COMPANY } from './company';
import { Cell, Kop, PrintedNote, idNumber, meaningful, s } from './common';

// Nota service A4 (FR-SRV-07). Isi mengikuti resources/views/service/print.blade.php: pelanggan & unit,
// tabel Pekerjaan & Jasa, tabel Parts, ringkasan (cara bayar, total, diskon, PPN, total net), tanda tangan.

const J = { no: '6%', nama: '50%', kategori: '26%', biaya: '18%' } as const;
const P = { no: '6%', nama: '46%', qty: '16%', harga: '16%', sub: '16%' } as const;

function SummaryLine({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', paddingVertical: 2 }}>
      <Text style={{ flex: 1, ...(strong ? s.bold : {}) }}>{label}</Text>
      <Text style={{ width: 110, ...s.right, ...(strong ? { ...s.bold, fontSize: 11 } : {}) }}>{value}</Text>
    </View>
  );
}

export function ServiceNota({ sv, printedAt }: { sv: ServiceDetail; printedAt: string }) {
  return (
    <Document title={`Nota ${sv.noService}`} author={COMPANY.name}>
      <Page size="A4" style={s.page}>
        <Kop title="NOTA SERVICE" />

        <Text style={s.title}>
          #{sv.noService} | {formatDateId(sv.tglService)}
        </Text>

        <View style={s.meta}>
          <View style={s.col}>
            <Text style={s.label}>Pelanggan :</Text>
            <Text>{sv.customer.name ?? '-'}</Text>
            {meaningful([sv.customer.address, sv.customer.email, sv.customer.phone]).map((v) => (
              <Text key={v}>{v}</Text>
            ))}
          </View>
          <View style={s.col}>
            <Text style={s.label}>Unit :</Text>
            <Text style={s.bold}>{sv.platNumber ?? '-'}</Text>
            <Text>{sv.unitName ?? ''}</Text>
          </View>
        </View>
        <View style={{ marginTop: 8 }}>
          <Text style={s.label}>Keluhan / pekerjaan :</Text>
          <Text>{sv.deskripsi}</Text>
        </View>
        <View style={s.rule} />

        {sv.jasa.length > 0 && (
          <View style={{ marginBottom: 12 }}>
            <Text style={s.sectionTitle}>Pekerjaan & Jasa</Text>
            <View style={s.table}>
              <View style={[s.tr, s.th, { borderTopWidth: 0 }]} fixed>
                <Cell w={J.no} first style={s.center}>
                  No
                </Cell>
                <Cell w={J.nama}>Pekerjaan</Cell>
                <Cell w={J.kategori}>Kategori</Cell>
                <Cell w={J.biaya} style={s.right}>
                  Biaya
                </Cell>
              </View>
              {sv.jasa.map((j, i) => (
                <View key={j.id} style={s.tr} wrap={false}>
                  <Cell w={J.no} first style={s.center}>
                    {i + 1}
                  </Cell>
                  <Cell w={J.nama}>{j.namaPekerjaan ?? '-'}</Cell>
                  <Cell w={J.kategori}>{j.kategori ?? '-'}</Cell>
                  <Cell w={J.biaya} style={s.right}>
                    {formatRupiah(j.biaya)}
                  </Cell>
                </View>
              ))}
            </View>
          </View>
        )}

        {sv.parts.length > 0 && (
          <View style={{ marginBottom: 12 }}>
            <Text style={s.sectionTitle}>Parts</Text>
            <View style={s.table}>
              <View style={[s.tr, s.th, { borderTopWidth: 0 }]} fixed>
                <Cell w={P.no} first style={s.center}>
                  No
                </Cell>
                <Cell w={P.nama}>Item</Cell>
                <Cell w={P.qty} style={s.center}>
                  Jumlah
                </Cell>
                <Cell w={P.harga} style={s.right}>
                  Harga
                </Cell>
                <Cell w={P.sub} style={s.right}>
                  Sub Total
                </Cell>
              </View>
              {sv.parts.map((p, i) => (
                <View key={p.id} style={s.tr} wrap={false}>
                  <Cell w={P.no} first style={s.center}>
                    {i + 1}
                  </Cell>
                  <Cell w={P.nama}>{p.partName ?? '-'}</Cell>
                  <Cell w={P.qty} style={s.center}>
                    {idNumber.format(p.jumlah)} {p.satuan ?? ''}
                  </Cell>
                  <Cell w={P.harga} style={s.right}>
                    {formatRupiah(p.harga)}
                  </Cell>
                  <Cell w={P.sub} style={s.right}>
                    {formatRupiah(p.subTotal)}
                  </Cell>
                </View>
              ))}
            </View>
          </View>
        )}

        <View style={{ flexDirection: 'row', ...s.table, padding: 8 }} wrap={false}>
          <View style={{ flex: 1 }}>
            <Text>
              Cara bayar : <Text style={s.bold}>{sv.caraBayar}</Text>
            </Text>
          </View>
          <View style={{ width: 250 }}>
            <SummaryLine label="Total pekerjaan" value={formatRupiah(sv.totalPekerjaan)} />
            <SummaryLine label="Total parts" value={formatRupiah(sv.totalParts)} />
            <SummaryLine label="Total (pekerjaan + parts)" value={formatRupiah(sv.totalAB)} />
            <SummaryLine label="Diskon" value={formatRupiah(sv.diskon)} />
            <SummaryLine label={`PPN (${sv.ppnPersen}%)`} value={formatRupiah(sv.ppnRupiah)} />
            <View style={{ borderTopWidth: 0.8, borderTopColor: '#111', marginTop: 3, paddingTop: 2 }}>
              <SummaryLine label="Total net" value={formatRupiah(sv.totalNet)} strong />
            </View>
          </View>
        </View>

        <View style={s.footer} wrap={false}>
          <View style={s.sign}>
            <Text>Pelanggan,</Text>
            <View style={s.signSpace} />
            <Text>( {sv.customer.name ?? '....................'} )</Text>
          </View>
          <View style={s.sign}>
            <Text>Pattallassang, {formatDateId(sv.tglService)}</Text>
            <View style={s.signSpace} />
            <Text>( {sv.createdBy ?? '....................'} )</Text>
          </View>
        </View>

        <PrintedNote printedAt={printedAt} docNo={sv.noService} />
      </Page>
    </Document>
  );
}

export function renderServiceNota(sv: ServiceDetail, printedAt: string): Promise<Buffer> {
  return renderToBuffer(<ServiceNota sv={sv} printedAt={printedAt} />);
}
