import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { loginSchema, type AuthUser, type LoginInput } from '@reparasi/shared';
import { api, ApiError, resetCsrf } from '../../lib/api';
import { meQuery } from '../../lib/auth';
import { applyFieldErrors } from '../../lib/notify';
import logoWhite from '../../assets/logo-white.png';

/** FR-AUTH-01: login email + password, pesan sama dengan aplikasi lama. */
export function LoginPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const { user } = await api.post<{ user: AuthUser }>('/api/auth/login', values);
      resetCsrf();
      queryClient.setQueryData(meQuery.queryKey, user);
      navigate('/home', { replace: true });
    } catch (err) {
      if (applyFieldErrors(err, setError)) return;
      setFormError(err instanceof ApiError ? err.message : 'Tidak dapat terhubung ke server');
    }
  });

  return (
    <div className="login-page">
      <img src={logoWhite} alt="Pattallassang Variasi" className="login-logo" width={240} height={58} />
      <form className="card login-card" onSubmit={onSubmit} noValidate>
        <div className="card-body p-4">
          <h1 className="h5 text-center mb-1">Sistem Bengkel</h1>
          <p className="text-center text-body-secondary small mb-4">Masuk untuk melanjutkan</p>

          {formError && (
            <div className="alert alert-danger py-2 small" role="alert">
              {formError}
            </div>
          )}

          <div className="mb-3">
            <label htmlFor="email" className="form-label">
              Email
            </label>
            <input
              id="email"
              type="text"
              autoComplete="username"
              autoFocus
              className={`form-control ${errors.email ? 'is-invalid' : ''}`}
              {...register('email')}
            />
            {errors.email && <div className="invalid-feedback">{errors.email.message}</div>}
          </div>

          <div className="mb-4">
            <label htmlFor="password" className="form-label">
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              className={`form-control ${errors.password ? 'is-invalid' : ''}`}
              {...register('password')}
            />
            {errors.password && <div className="invalid-feedback">{errors.password.message}</div>}
          </div>

          <button type="submit" className="btn btn-primary w-100" disabled={isSubmitting}>
            {isSubmitting ? 'Memproses…' : 'Login'}
          </button>
        </div>
      </form>
    </div>
  );
}
