// Links internos fora do cabeçalho: se houver rascunho, quem exibe o diálogo
// (AppHeader) assume a navegação; sem rascunho o link segue normalmente.
type LeaveHandler = (event: { preventDefault: () => void }, href: string) => void;

let leaveHandler: LeaveHandler | null = null;

export function registerLeaveHandler(handler: LeaveHandler): () => void {
  leaveHandler = handler;
  return () => {
    if (leaveHandler === handler) leaveHandler = null;
  };
}

export function guardInternalLink(event: { preventDefault: () => void; currentTarget: { getAttribute: (name: string) => string | null } }): void {
  const href = event.currentTarget.getAttribute("href");
  if (href) leaveHandler?.(event, href);
}
