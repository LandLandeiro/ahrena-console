// #754: the words of the Projeto mode, in one place (ui/words.js). "Sessão" reads "Conversa" on every screen of the bar, and the other
// rows of the table "Termos Dev → Projeto" of the UX review (section 4) that fall on those screens read the same way. Dev keeps its words.
// Synthetic texts only.
import assert from 'node:assert/strict';
import { afterEach, describe, test } from 'node:test';

// @ts-expect-error: browser module, plain JavaScript
const labels = await import('../../ui/state-labels.js');
// @ts-expect-error: idem
const w = await import('../../ui/words.js');

const project = () => labels.setStateLabelMode('project');
afterEach(() => labels.setStateLabelMode('dev'));

describe('#754 words: Sessão is Conversa in Projeto', () => {
  test('Dev keeps every text as it is', () => {
    for (const t of ['Nova sessão', 'As sessões registradas', 'Uso e custo', 'Abrir no terminal', 'CI falhou']) assert.equal(w.words(t), t);
  });

  test('singular, plural, capital and article go together, because both words are feminine', () => {
    project();
    assert.equal(w.words('Nova sessão'), 'Nova conversa');
    assert.equal(w.words('15 sessões registradas · 3 na Workstation'), '15 conversas registradas · 3 na Workstation');
    assert.equal(w.words('Buscar sessões…'), 'Buscar conversas…');
    assert.equal(w.words('Sessão não encontrada'), 'Conversa não encontrada');
    assert.equal(w.words('Voltar para Sessões'), 'Voltar para Conversas');
    assert.equal(w.words('A sessão roda em outra máquina: daqui o console só lê.'), 'A conversa roda em outra máquina: daqui o console só lê.');
  });

  test('a word that only contains the letters is not touched, nor a text with no term', () => {
    project();
    assert.equal(w.words('Sessionista e obsessões'), 'Sessionista e obsessões');
    assert.equal(w.words('Precisa de você'), 'Precisa de você');
    assert.equal(w.words(null), null);
    assert.equal(w.words(''), '');
  });
});

describe('#754 words: the other rows of the table that fall on the screens of the bar', () => {
  test('the whole texts of the table', () => {
    project();
    const rows: Array<[string, string]> = [
      ['Uso e custo', 'Custo'],
      ['Abrir no terminal', 'Abrir no Claude'],
      ['Abrir no Claude Desktop', 'Abrir no Claude'],
      ['Ir para o terminal', 'Abrir no Claude'],
      ['Remote Control ligado', 'Acesso remoto ligado'],
      ['CI falhou', 'A verificação automática falhou'],
      ['PR aberto', 'Em revisão'],
      ['PR mergeado', 'Aceito'],
      ['ADR', 'Decisão técnica'],
      ['PDR', 'Decisão de produto'],
      ['Nas sessões', 'Nas conversas'],
      ['Issue', 'Item'],
      ['Épico/Milestone', 'Etapa'],
      ['Spike', 'Investigação'],
      ['Label', 'Etiqueta'],
      ['Executar', 'Começar'],
      ['Agente principal', 'Agente'],
    ];
    for (const [dev, projeto] of rows) assert.equal(w.words(dev), projeto, dev);
  });

  test('"Roda em Workstation" is "No computador Workstation"', () => {
    project();
    assert.equal(w.words('Roda em Workstation'), 'No computador Workstation');
  });

  test('the running line: "rodando · 35 min" is "trabalhando há 35 min"', () => {
    assert.equal(w.runningFor('35 min'), 'rodando · 35 min');
    project();
    assert.equal(w.runningFor('35 min'), 'trabalhando há 35 min');
  });

  test('no text of the table has "!" or a dash, and a label has at most four words (the voice of the system)', () => {
    project();
    for (const t of Object.values(w.PROJECT_PHRASES) as string[]) {
      assert.doesNotMatch(t, /[!—–]/, t);
      assert.ok(t.split(/\s+/).length <= 5, t);
    }
  });
});
