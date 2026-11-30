/* The one map of words of the Projeto mode (#754, ADR-0028, section 4 of the UX review, table "Termos Dev → Projeto"). state-labels.js
   keeps the words of the states; this file keeps the others: the terms a text carries ("Sessão" is "Conversa") and the whole texts of
   the table. A screen asks `words(text)` for what it writes and never decides by mode itself; Dev gets the text back as it came.
   Internal names (routes, ids, classes, keys) are never run through here, only what the person reads. */

import { boardColumnLabel, stateLabelMode } from './state-labels.js';

/** The whole texts of the table, Dev to Projeto; a text that is not here is kept. */
export const PROJECT_PHRASES = Object.freeze({
  'Uso e custo': 'Custo',
  'Abrir no terminal': 'Abrir no Claude',
  'Abrir no Claude Desktop': 'Abrir no Claude',
  'Ir para o terminal': 'Abrir no Claude',
  'Remote Control ligado': 'Acesso remoto ligado',
  'Aberta no Claude Desktop': 'Aberta no Claude',
  'Aberta no terminal': 'Aberta no Claude',
  Analytics: 'Custo',
  'Por status do Project': 'Status',
  'CI falhou': 'A verificação automática falhou',
  'PR aberto': boardColumnLabel('review'),
  'PR mergeado': 'Aceito',
  ADR: 'Decisão técnica',
  ADRs: 'Decisões técnicas',
  PDRs: 'Decisões de produto',
  PDR: 'Decisão de produto',
  'Nas sessões': 'Nas conversas',
  'Das sessões': 'Decisões nas conversas',
  Issue: 'Item',
  'Épico/Milestone': 'Etapa',
  Milestone: 'Etapa',
  Spike: 'Investigação',
  Label: 'Etiqueta',
  Executar: 'Começar',
  'Agente principal': 'Agente',
  Subagentes: 'Ajudantes',
  Épico: 'Etapa',
  'Executar plano': 'Começar',
  'o épico': 'a etapa',
  'Status do Project': 'Status',
});

// #754: "Sessão" and "Sessões" are feminine, like "Conversa" and "Conversas": the article and the adjective need no change.
// #754: The tooltips that name a technical thing; they are kept apart from the table so its voice rules (short, no dash) hold for the labels.
const PROJECT_TITLES = Object.freeze({
  'Abre o terminal padrão e roda claude --resume na pasta da sessão': 'Abre a conversa no terminal padrão',
  // #754: The criteria of the board columns, which say what puts a card there.
  'PR aberto esperando o Argos': 'Em revisão, esperando o Argos',
  'Precisa de você, 3 rodadas ou CI falhou': 'Precisa de você, 3 revisões ou a verificação falhou',
  'PR mergeado ou issue fechada': 'Aceito ou item fechado',
});

const SESSION = /(?<!\p{L})([Ss])ess(ão|ões)(?!\p{L})/gu;
const WHERE_RUNS = /^Roda em (.+)$/u;
// #754: "Planejar / Executar" is "Planejar / Começar": a text that starts with the verb keeps the rest.
const RUN_VERB = /^Executar(?!\p{L})/u;
const DESKTOP_OR_TERMINAL = /(?<!\p{L})no (Claude Desktop|terminal)(?!\p{L})/u;

/** `true` while the console reads in Projeto. */
export const inProject = () => stateLabelMode() === 'project';

/** What the person reads in the current mode: the text itself in Dev; in Projeto, the text of the table or the text with its terms changed. */
export function words(text) {
  if (typeof text !== 'string' || !inProject()) return text;
  if (Object.hasOwn(PROJECT_PHRASES, text)) return PROJECT_PHRASES[text];
  if (Object.hasOwn(PROJECT_TITLES, text)) return PROJECT_TITLES[text];
  const where = WHERE_RUNS.exec(text);
  if (where) return `No computador ${where[1]}`;
  return text.replace(RUN_VERB, 'Começar').replace(DESKTOP_OR_TERMINAL, 'no Claude').replace(SESSION, (_, first, ending) => `${first === 'S' ? 'C' : 'c'}onversa${ending === 'ões' ? 's' : ''}`);
}
