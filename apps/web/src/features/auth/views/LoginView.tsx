import iconoEscudo from '@/shared/assets/icons/shield-check.svg';
import { Icon } from '@/shared/components/atoms/Icon';
import { Logo } from '@/shared/components/atoms/Logo';
import { LoginForm } from '../components/LoginForm';

export function LoginView() {
  return (
    <main className="relative isolate flex min-h-dvh flex-col items-center justify-center overflow-hidden px-4 py-12">
      {/* Halo azul de la marca, muy suave, detrás de la tarjeta. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[-12rem] -z-10 h-[36rem] w-[56rem] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(18_101_181/0.14),transparent)]"
      />

      <Logo alto={44} />

      <div className="mt-10 w-full max-w-[420px] rounded-3xl border border-hairline bg-surface p-8 shadow-flotante sm:p-10">
        <h1 className="text-[26px] font-bold leading-tight tracking-[-0.03em] text-ink">Bienvenido</h1>
        <p className="mt-2 text-[15px] text-muted">Entra con el usuario y la contraseña de tu farmacia para hacer tus pedidos.</p>
        <div className="mt-8">
          <LoginForm />
        </div>
      </div>

      <p className="mt-8 flex items-center gap-2 text-sm text-muted">
        <Icon src={iconoEscudo} className="text-accent" />
        Conexión privada de Larokifarm
      </p>
      <p className="mt-2 text-xs text-muted">¿Problemas para entrar? Contacta con Larokifarm.</p>
    </main>
  );
}
