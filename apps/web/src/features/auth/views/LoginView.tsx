import { Clock, PackageCheck, ShieldCheck } from 'lucide-react';
import { Logo } from '@/shared/components/atoms/Logo';
import { LoginForm } from '../components/LoginForm';

const ventajas = [
  { icono: PackageCheck, titulo: 'Disponibilidad al momento', texto: 'Consulta qué hay en almacén antes de pedir.' },
  { icono: Clock, titulo: 'Pedido en segundos', texto: 'Busca, añade y envía. Sabrás al instante qué se sirve.' },
  { icono: ShieldCheck, titulo: 'Red privada', texto: 'Solo accesible desde la VPN de Larokifarm.' },
];

export function LoginView() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-marca-800 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-32 -top-32 size-[28rem] rounded-full bg-marca-600/40 blur-3xl"
        />
        <Logo claro className="relative text-lg" />
        <div className="relative max-w-md space-y-8">
          <p className="text-3xl font-semibold leading-tight tracking-tight">
            Los pedidos de tu farmacia, directos al almacén de Larokifarm.
          </p>
          <ul className="space-y-5">
            {ventajas.map(({ icono: Icono, titulo, texto }) => (
              <li key={titulo} className="flex gap-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/10">
                  <Icono className="size-5" aria-hidden="true" />
                </span>
                <span>
                  <span className="block font-medium">{titulo}</span>
                  <span className="block text-sm text-marca-100">{texto}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-marca-100">Protocolo FEDICOM v3</p>
      </aside>

      <main className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-sm">
          <Logo className="mb-10 text-lg lg:hidden" />
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Accede a tu cuenta</h1>
          <p className="mb-8 mt-2 text-sm text-slate-600">Entra con el usuario y la contraseña de tu farmacia.</p>
          <LoginForm />
          <p className="mt-8 text-xs text-slate-600">¿Problemas para entrar? Contacta con Larokifarm.</p>
        </div>
      </main>
    </div>
  );
}
