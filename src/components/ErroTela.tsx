import { Component, type ErrorInfo, type ReactNode } from "react";

interface Estado { erro: Error | null }

/**
 * Rede de segurança das telas: se uma tela quebrar ao desenhar, mostra o erro
 * e um botão para recarregar em vez de deixar a página inteira em branco.
 * `chave` muda a cada navegação para a tela seguinte voltar a funcionar.
 */
export class ErroTela extends Component<{ children: ReactNode; chave?: string }, Estado> {
  state: Estado = { erro: null };

  static getDerivedStateFromError(erro: Error): Estado {
    return { erro };
  }

  componentDidCatch(erro: Error, info: ErrorInfo) {
    console.error("Erro na tela:", erro, info.componentStack);
  }

  componentDidUpdate(anterior: { chave?: string }) {
    if (this.state.erro && anterior.chave !== this.props.chave) this.setState({ erro: null });
  }

  render() {
    const { erro } = this.state;
    if (!erro) return this.props.children;
    return (
      <div className="mx-auto my-10 max-w-xl space-y-3 rounded-2xl border border-rose-500/40 bg-rose-500/5 p-6 text-sm">
        <p className="text-base font-semibold">Esta tela encontrou um erro</p>
        <p className="text-muted-foreground">
          Recarregue a página. Se continuar, envie um print desta mensagem para o suporte.
        </p>
        <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-lg bg-muted p-3 text-xs">
          {erro.name}: {erro.message}
        </pre>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => window.location.reload()}
            className="rounded-lg bg-primary px-3 py-2 text-primary-foreground">Recarregar</button>
          <button type="button" onClick={() => { window.location.href = "/dashboard"; }}
            className="rounded-lg border px-3 py-2">Ir para o início</button>
        </div>
      </div>
    );
  }
}
