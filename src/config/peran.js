// Delapan peran SIBOS. Satu pengguna boleh memiliki lebih dari satu peran.
export const PERAN = {
  bendahara: { label: 'Bendahara (Admin)', singkat: 'Bendahara', warna: 'bg-biru/10 text-biru dark:bg-biru/20 dark:text-blue-300', ikon: 'ShieldCheck' },
  tim_bos: { label: 'Tim BOS', singkat: 'Tim BOS', warna: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300', ikon: 'UsersRound' },
  kepala_sekolah: { label: 'Kepala Sekolah', singkat: 'Kepsek', warna: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300', ikon: 'Stamp' },
  komite: { label: 'Komite', singkat: 'Komite', warna: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300', ikon: 'Handshake' },
  pengurus_barang: { label: 'Pengurus Barang', singkat: 'Pengurus Barang', warna: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300', ikon: 'PackageCheck' },
  // Gelombang 2 (no. 17)
  bendahara_pembantu: { label: 'Bendahara Pembantu', singkat: 'Bend. Pembantu', warna: 'bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300', ikon: 'UserCog',
    ket: 'Asisten Bendahara: mencatat belanja, honor & transpor, dokumen SPJ, agenda surat, rekanan, dan setoran pajak. Tidak bisa menghapus transaksi, mengubah gaji, pengaturan, atau pengguna.' },
  bendahara_kas: { label: 'Bendahara Kas', singkat: 'Bend. Kas', warna: 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300', ikon: 'Vault',
    ket: 'Pengelola kas di luar dana BOS (iuran, arisan, zakat, dana sosial): hanya menu Kas Lain & Iuran.' },
  tata_usaha: { label: 'Tata Usaha', singkat: 'Tata Usaha', warna: 'bg-violet-50 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300', ikon: 'Mailbox',
    ket: 'Surat-menyurat: paket kegiatan (undangan, surat tugas, SPPD, rekomendasi, izin siswa), unggah surat bertanda tangan, dan Buku Agenda. Tidak bisa mengubah keuangan.' },
}

// Hak per fitur → peran yang boleh (dipakai auth.bisa('fitur'); aturan database di Supabase sejalan dengan ini)
export const HAK = {
  belanja: ['bendahara', 'bendahara_pembantu'],
  kas_lain: ['bendahara', 'bendahara_kas'],
  surat: ['bendahara', 'bendahara_pembantu', 'tata_usaha'],
}

export const SEMUA_PERAN = Object.keys(PERAN)
