/**
 * Fluxos de conversa por conta do Instagram. Cada conta conectada aponta para um fluxo (coluna ig_contas.fluxo).
 * Para outra conta/cliente: crie um fluxo aqui e conecte a conta com state=fluxo:<nome>. Contas sem fluxo só recebem, o robô não responde.
 */
import { EMAIL_RE, onboarding } from './cortex.js';

const PERGUNTAS = {
  nome: 'Bora! Pra começar, qual é o teu nome?',
  barbearia: 'Qual é o nome da barbearia?',
  email: 'Qual é o e-mail do dono? É por ele que o acesso vai ser liberado.',
  whatsapp: 'Qual é o WhatsApp (com DDD)?',
  barbeiros: 'Quantos barbeiros trabalham aí, contando contigo?',
};

function resumo(d) {
  return `Confere se está tudo certo:\n\nNome: ${d.nome}\nBarbearia: ${d.barbearia}\nE-mail: ${d.email_dono}\nWhatsApp: ${d.whatsapp}\nBarbeiros: ${d.num_barbeiros}\n\nResponde SIM pra enviar ou CORRIGIR pra refazer.`;
}

const cortex = {
  /** Recebe { etapa, dados, texto, ctx } e devolve { etapa, dados, respostas[] }. etapa null = conversa encerrada. */
  async passo({ etapa, dados, texto, ctx }) {
    const t = texto.trim();
    const cmd = t.toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    if (cmd === 'TESTAR') return { etapa: 'nome', dados: {}, respostas: [PERGUNTAS.nome] };
    if (!etapa) return { etapa: null, dados, respostas: [] }; // fora do fluxo: não responde

    switch (etapa) {
      case 'nome':
        if (t.length < 2) return { etapa, dados, respostas: [PERGUNTAS.nome] };
        return { etapa: 'barbearia', dados: { ...dados, nome: t.slice(0, 160) }, respostas: [PERGUNTAS.barbearia] };
      case 'barbearia':
        if (t.length < 2) return { etapa, dados, respostas: [PERGUNTAS.barbearia] };
        return { etapa: 'email', dados: { ...dados, barbearia: t.slice(0, 160) }, respostas: [PERGUNTAS.email] };
      case 'email': {
        const e = t.toLowerCase();
        if (!EMAIL_RE.test(e)) return { etapa, dados, respostas: ['Esse e-mail parece incompleto. Manda de novo, tipo nome@gmail.com'] };
        return { etapa: 'whatsapp', dados: { ...dados, email_dono: e }, respostas: [PERGUNTAS.whatsapp] };
      }
      case 'whatsapp': {
        const w = t.replace(/\D/g, '');
        if (w.length < 10 || w.length > 13) return { etapa, dados, respostas: ['Não consegui ler o número. Manda com DDD, tipo 11 98888-1234'] };
        return { etapa: 'barbeiros', dados: { ...dados, whatsapp: w }, respostas: [PERGUNTAS.barbeiros] };
      }
      case 'barbeiros': {
        const n = Number((t.match(/\d+/) || [])[0]);
        if (!Number.isInteger(n) || n < 1 || n > 500) return { etapa, dados, respostas: ['Me diz só o número de barbeiros, tipo 3'] };
        const d = { ...dados, num_barbeiros: n };
        return { etapa: 'confirmar', dados: d, respostas: [resumo(d)] };
      }
      case 'confirmar':
        if (cmd === 'CORRIGIR') return { etapa: 'nome', dados: {}, respostas: ['Sem problema, vamos de novo.', PERGUNTAS.nome] };
        if (cmd !== 'SIM') return { etapa, dados, respostas: ['Responde SIM pra enviar ou CORRIGIR pra refazer.'] };
        await onboarding({ ...dados, instagram_username: ctx.username || null }, {
          data_dm: ctx.dataDm, ig_conta_id: ctx.contaId, ig_sender_id: ctx.senderId,
        });
        // A mensagem não promete acesso: ele é confirmado e enviado depois, pela equipe.
        return {
          etapa: null, dados: {},
          respostas: [dados.num_barbeiros > 2
            ? `Recebido! Como são ${dados.num_barbeiros} barbeiros, o BASIC (até 2) não cobre — vou confirmar o plano certo pra vocês e te mando o acesso aqui no DM.`
            : 'Recebido! Vou confirmar teu plano e te mandar o acesso aqui mesmo no DM. Teste com 2 meses grátis, começando no BASIC.'],
        };
      default:
        return { etapa: null, dados: {}, respostas: [] };
    }
  },
};

export const FLUXOS = { cortex };
