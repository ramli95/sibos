/** "Kec. Manggala": tempat tanda tangan & bagian alamat di semua cetakan ARKAS */
export const kecamatanArkas = (profil = {}) => `Kec. ${profil.kecamatan || (String(profil.alamat || '').match(/Kec\.\s*([^,]+)/i) || [])[1] || 'Manggala'}`
