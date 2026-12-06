import { z } from 'zod';

// Pesan mengikuti AuthController lama (FR-AUTH-01). Format email tidak divalidasi, sama seperti aplikasi lama.
export const loginSchema = z.object({
  email: z.string({ error: 'Email wajib diisi' }).trim().min(1, 'Email wajib diisi'),
  password: z.string({ error: 'Password wajib diisi' }).min(1, 'Password wajib diisi'),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const LOGIN_FAILED_MESSAGE = 'Email atau password salah';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
}
