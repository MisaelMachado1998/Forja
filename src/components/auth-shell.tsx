import { Logo } from "./logo";

/** Moldura das telas fora do app: entrar, convite, sem acesso e erros. */
export function AuthShell(props: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-5 py-10">
      <Logo />
      <div className="card flex flex-col gap-5 p-6">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-xl font-bold tracking-tight">{props.title}</h1>
          {props.subtitle && <p className="leading-relaxed text-muted">{props.subtitle}</p>}
        </div>
        {props.children}
      </div>
    </main>
  );
}
