const KEY = 'wai:home-entrance';

/** Marca que a próxima abertura da Home vem de um login recém-concluído (toca a animação de entrada). */
export function markHomeEntrance() {
  try { sessionStorage.setItem(KEY, '1'); } catch { /* noop */ }
}

export function clearHomeEntrance() {
  try { sessionStorage.removeItem(KEY); } catch { /* noop */ }
}

/** Lê e limpa a marca: a animação toca uma única vez por login. */
export function consumeHomeEntrance(): boolean {
  try {
    const on = sessionStorage.getItem(KEY) === '1';
    if (on) sessionStorage.removeItem(KEY);
    return on;
  } catch {
    return false;
  }
}
