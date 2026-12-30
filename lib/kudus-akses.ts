// Rekap Cabang Kudus hanya untuk satu akun pribadi (dipakai di server & di layar).
export const KUDUS_EMAIL = 'itonaruto@gmail.com';
export const bolehKudus = (email?: string | null) => String(email || '').trim().toLowerCase() === KUDUS_EMAIL;
