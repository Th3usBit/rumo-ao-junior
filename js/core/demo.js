// =========================================================
// demo.js — progresso de EXEMPLO para quem abre o site pela
// primeira vez e quer ver o app funcionando.
//
// Simula alguém no dia 28 do plano (semana 4), com 64% de progresso geral: tarefas feitas,
// trilhas avançadas, flashcards com revisões pendentes, quiz e
// horas de estudo. Tudo é gerado a partir dos arquivos de /data,
// com sorteio de semente fixa (o exemplo é sempre o mesmo).
// Nada disso é salvo: veja entrarDemo() em estado.js.
// =========================================================

import { hojeISO, somarDias } from '../lib/datas.js';

const DIA_DO_PLANO = 28;
const DIA_SEM_ESTUDO = 20;
const PROGRESSO_GERAL = 0.64; // trilhas + cronograma, como no card "Progresso geral" // um dia "furado" para a sequência ficar realista

function sorteador(semente) {
  let s = semente;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Monta um estado parcial de exemplo; estado.js completa com os valores iniciais. */
export function estadoDemo(dados, hoje = hojeISO()) {
  const rnd = sorteador(20261128);
  const inicio = somarDias(hoje, -(DIA_DO_PLANO - 1));
  const dataDoDia = (n) => somarDias(inicio, n - 1);
  const diaAleatorio = (ate = DIA_DO_PLANO) => dataDoDia(1 + Math.floor(rnd() * ate));

  const s = {
    config: { dataInicio: inicio, metaHorasSemana: 8 },
    trilhas: { feitos: {}, notas: {} },
    cronograma: { feitas: {} },
    flashcards: { progresso: {}, novosHoje: { data: hoje, qtd: 6, extra: 0 }, reforco: { data: null, ids: [] }, meus: [] },
    quiz: { questoes: {}, porTema: {}, tentativas: [] },
    sessoes: [],
    diario: {},
    atividade: {}
  };

  // Cronograma: dias anteriores completos, o dia atual pela metade.
  let numero = 0;
  for (const semana of dados.cronograma?.semanas ?? []) {
    for (const dia of semana.dias) {
      numero += 1;
      if (numero > DIA_DO_PLANO) break;
      const tarefas = numero < DIA_DO_PLANO ? dia.tarefas : dia.tarefas.slice(0, Math.ceil(dia.tarefas.length / 2));
      for (const t of tarefas) s.cronograma.feitas[t.id] = numero === DIA_SEM_ESTUDO ? dataDoDia(numero + 1) : dataDoDia(numero);
    }
  }

  // Trilhas: marca itens (mais nos primeiros tópicos de cada trilha) até o progresso geral bater a meta.
  const topicos = (dados.trilhas?.trilhas ?? []).flatMap((t) => t.topicos.map((topico, i) => ({ topico, i })));
  const totalItens = topicos.reduce((n, { topico }) => n + topico.checklist.length, 0);
  const totalTarefas = (dados.cronograma?.semanas ?? []).reduce((n, sem) => n + sem.dias.reduce((m, d) => m + d.tarefas.length, 0), 0);
  let faltam = Math.round((totalItens + totalTarefas) * PROGRESSO_GERAL) - Object.keys(s.cronograma.feitas).length;
  const pesos = topicos.map(({ i }) => Math.max(0.15, 1 - i * 0.1 + (rnd() - 0.5) * 0.2));
  const somaPesos = topicos.reduce((n, { topico }, k) => n + topico.checklist.length * pesos[k], 0);
  const fator = Math.max(0, faltam) / somaPesos;
  topicos.forEach(({ topico }, k) => {
    const qtd = Math.min(topico.checklist.length, Math.floor(topico.checklist.length * pesos[k] * fator), Math.max(0, faltam));
    for (const item of topico.checklist.slice(0, qtd)) s.trilhas.feitos[item.id] = diaAleatorio();
    faltam -= qtd;
  });
  // acerta o arredondamento com os primeiros itens ainda livres
  for (const { topico } of topicos) {
    for (const item of topico.checklist) {
      if (faltam <= 0) break;
      if (!s.trilhas.feitos[item.id]) {
        s.trilhas.feitos[item.id] = diaAleatorio();
        faltam -= 1;
      }
    }
  }

  // Dias com estudo, sessões e horas.
  for (let n = 1; n <= DIA_DO_PLANO; n += 1) {
    if (n === DIA_SEM_ESTUDO) continue;
    const data = dataDoDia(n);
    s.atividade[data] = 3 + Math.floor(rnd() * 9);
    const blocos = n === DIA_DO_PLANO ? 1 : 1 + Math.floor(rnd() * 3);
    for (let b = 0; b < blocos; b += 1) {
      const minutos = [25, 25, 50, 45, 30][Math.floor(rnd() * 5)];
      s.sessoes.push({
        id: `demo-sessao-${n}-${b}`,
        data,
        inicio: `${data}T${String(19 + b).padStart(2, '0')}:00:00.000Z`,
        minutos,
        origem: 'pomodoro',
        descricao: 'Sessão de exemplo'
      });
    }
  }

  // Flashcards: os primeiros cartões já estudados; alguns vencem hoje.
  const cartoes = dados.flashcards?.cartoes ?? [];
  cartoes.slice(0, 150).forEach((c, i) => {
    const rep = 1 + Math.floor(rnd() * 4);
    const intervalo = [1, 6, 15, 38][rep - 1];
    const ultima = diaAleatorio(DIA_DO_PLANO - 1);
    const proxima = i % 11 === 0 ? hoje : somarDias(hoje, 1 + Math.floor(rnd() * 20));
    s.flashcards.progresso[c.id] = {
      rep,
      ef: Math.round((2.2 + rnd() * 0.5) * 1000) / 1000,
      intervalo,
      proxima,
      revisoes: rep + Math.floor(rnd() * 2),
      lapsos: rnd() < 0.2 ? 1 : 0,
      ultima
    };
  });

  // Quiz: parte das questões respondidas, ~70% de acerto.
  const questoes = dados.quiz?.questoes ?? [];
  questoes.slice(0, 72).forEach((q) => {
    const certa = rnd() < 0.7;
    const data = diaAleatorio();
    s.quiz.questoes[q.id] = { total: 1, acertos: certa ? 1 : 0, ultimaData: data, ultimaCorreta: certa };
    const t = (s.quiz.porTema[q.tema] ??= { total: 0, acertos: 0, recentes: [] });
    t.total += 1;
    if (certa) t.acertos += 1;
    t.recentes = [...t.recentes, certa ? 1 : 0].slice(-20);
  });
  for (let k = 0; k < 8; k += 1) {
    const total = 10;
    s.quiz.tentativas.push({
      id: `demo-quiz-${k}`,
      data: dataDoDia(2 + k * 2),
      modo: k % 3 === 2 ? 'prova' : 'estudo',
      tema: null,
      total,
      respondidas: total,
      acertos: Math.min(total, 5 + Math.floor(k / 2) + Math.floor(rnd() * 2)),
      duracaoSeg: 420 + Math.floor(rnd() * 300)
    });
  }

  // Diário: três registros recentes.
  const registros = [
    ['Revisei closures e o event loop.', 'Diferença entre microtask e macrotask.', 'Fazer o quiz de JavaScript.'],
    ['Montei uma API REST pequena com Express.', 'Status HTTP de erro de validação.', 'Escrever testes da API.'],
    ['Pratiquei SQL com JOIN e GROUP BY.', 'LEFT JOIN com filtro no WHERE.', 'Simulado da semana 3.']
  ];
  registros.forEach(([estudei, dificil, proximo], i) => {
    const data = dataDoDia(DIA_DO_PLANO - 1 - i * 2);
    s.diario[data] = { estudei, dificil, proximo, atualizadoEm: `${data}T22:00:00.000Z` };
  });

  return s;
}
