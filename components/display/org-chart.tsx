interface OrgChartPerson {
  id: string;
  name: string;
  role: string;
  level: number;
}

// Bagan struktur organisasi berjenjang (bukan tabel datar) — dikelompokkan per person.level
// (0 = paling atas), lalu digambar sebagai pohon: garis batang vertikal turun dari tengah
// tingkat di atasnya, disambung garis mendatar ("bus") selebar baris kalau tingkat itu berisi
// lebih dari satu orang, lalu cabang kecil turun ke tiap kotak. Dipakai di TV (app/display)
// DAN preview admin (app/manajemen/kepengurusan) — sengaja sama persis biar tidak ada beda
// antara yang dilihat admin saat menyusun dan yang benar-benar tampil di TV.
export function OrgChart({ items, accentColor }: { items: OrgChartPerson[]; accentColor: string }) {
  const levels = new Map<number, OrgChartPerson[]>();
  for (const p of items) {
    const row = levels.get(p.level) ?? [];
    row.push(p);
    levels.set(p.level, row);
  }
  const sortedLevels = Array.from(levels.keys()).sort((a, b) => a - b);

  return (
    <div className="flex max-h-full w-full max-w-6xl flex-col items-center overflow-hidden">
      <div
        className="mb-3 rounded-full px-8 py-1.5 text-center text-xl font-semibold text-black"
        style={{ backgroundColor: accentColor }}
      >
        Struktur Organisasi Masjid
      </div>
      {sortedLevels.map((level, levelIndex) => {
        const row = levels.get(level)!;
        return (
          <div key={level} className="flex flex-col items-center">
            {levelIndex > 0 && <div className="h-4 w-px" style={{ backgroundColor: accentColor }} />}
            <div className="relative inline-flex items-start gap-5 px-1 py-0">
              {row.length > 1 && (
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px" style={{ backgroundColor: accentColor }} />
              )}
              {row.map((p) => (
                <div key={p.id} className="flex flex-col items-center pb-2">
                  <div className="h-3 w-px" style={{ backgroundColor: accentColor }} />
                  <div
                    className="min-w-[9rem] max-w-[15rem] rounded-xl border px-3 py-1.5 text-center shadow-lg"
                    style={{ borderColor: accentColor, backgroundColor: 'rgba(0,0,0,0.65)' }}
                  >
                    <p className="text-sm font-semibold leading-tight text-white">{p.name}</p>
                    <p className="text-xs leading-tight" style={{ color: accentColor }}>{p.role}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
