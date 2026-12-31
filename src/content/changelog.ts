export type ChangelogEntry = {
  version: string;
  releasedAt: string;
  title: string;
  summary: string;
  highlights: string[];
};

// A primeira entrada deve sempre corresponder à versão de package.json.
// O teste unitário falha quando uma nova versão é criada sem atualizar este histórico.
export const changelog: ChangelogEntry[] = [
  {
    version: "0.36.1",
    releasedAt: "2026-12-31",
    title: "Correções nos avisos por e-mail e nas escalas",
    summary:
      "A administração agora pode conferir os turnos salvos de cada pessoa e ativar os avisos sem receber uma mensagem de erro indevida.",
    highlights: [
      "Ao selecionar um membro, você vê os horários, as datas e quais escalas já estão em vigor ou começam mais tarde.",
      "A seleção de membro fica bloqueada enquanto o turno é salvo para evitar trocas por engano.",
      "Ao salvar as preferências de e-mail, a tela confirma a alteração e mantém a senha já cadastrada.",
    ],
  },
  {
    version: "0.36.0",
    releasedAt: "2026-12-30",
    title: "Escalas do grupo e convites personalizados",
    summary:
      "Administradores podem ajudar a preencher a agenda dos membros e preparar um convite com a cara do grupo.",
    highlights: [
      "Em Escalas, veja quem está sem escala ativa e cadastre turnos, folgas, férias e horários avulsos para outra pessoa.",
      "A cada cadastro, escolha se a pessoa deve receber um aviso por e-mail. Ela pode conferir e ajustar o registro na própria agenda.",
      "Personalize o assunto e a mensagem dos convites, confira a prévia e salve um modelo para toda a administração.",
    ],
  },
  {
    version: "0.35.1",
    releasedAt: "2026-12-27",
    title: "Lembretes de eventos mais diretos",
    summary: "Simplificamos os e-mails de presença e de pendências financeiras.",
    highlights: [
      "Os lembretes destacam os detalhes do evento, os valores pendentes e os links para o Juntaê.",
    ],
  },
  {
    version: "0.35.0",
    releasedAt: "2026-12-26",
    title: "Lembretes para quem vai ao evento",
    summary:
      "Administradores agora podem enviar os detalhes do evento por e-mail para quem marcou “Vou”.",
    highlights: [
      "Cada pessoa recebe a data, o local e o link do evento. Quem escolheu dias específicos também recebe a lista desses dias.",
      "Os lembretes para confirmados, para quem ainda não respondeu e para quem tem pendências financeiras têm botões separados.",
      "Se a primeira consulta ao endereço do servidor de e-mail falhar, o Juntaê tenta novamente e explica melhor o problema.",
      "Atualizamos as dependências e removemos ferramentas desnecessárias da imagem Docker para reduzir riscos de segurança.",
    ],
  },
  {
    version: "0.34.0",
    releasedAt: "2026-12-26",
    title: "Lembretes de eventos por e-mail",
    summary:
      "Administradores agora podem lembrar confirmações de presença e pendências financeiras usando o e-mail da comunidade.",
    highlights: [
      "Lembretes de confirmação são enviados individualmente somente para membros que ainda não responderam ao evento.",
      "Cobranças podem reunir de um a dez eventos, mostrando para cada pessoa apenas seus próprios valores pendentes.",
      "Os e-mails incluem dados, valores e links diretos para conferir ou responder no Juntaê.",
      "Uma nova permissão na configuração SMTP controla os lembretes manuais separadamente de convites e comunicados.",
      "Limites de envio, confirmação prévia, histórico sanitizado e autorização administrativa ajudam a evitar disparos indevidos.",
    ],
  },
  {
    version: "0.33.0",
    releasedAt: "2026-12-09",
    title: "Amigo secreto",
    summary:
      "Organize o amigo secreto da comunidade com prazo de inscrição e resultado privado para cada participante.",
    highlights: [
      "Cada pessoa confirma a própria participação até a data e horário definidos por quem organiza.",
      "Após o prazo, criador e administradores podem realizar o sorteio, sem nomes repetidos ou autoatribuição.",
      "Cada participante consulta somente quem tirou; a lista completa exige confirmação explícita de um administrador.",
      "Pares e nomes ficam preservados, e o sorteio não pode ser refeito após a confirmação.",
    ],
  },
  {
    version: "0.32.2",
    releasedAt: "2026-12-01",
    title: "Atualizações de segurança",
    summary: "Correções de segurança nas dependências da aplicação e na base da imagem Docker.",
    highlights: [
      "Next.js e sua configuração ESLint atualizados para 15.5.29.",
      "Effect, dependência do Prisma, atualizado para 3.22.1 para corrigir negação de serviço por expressões regulares.",
      "A imagem Docker utiliza Node.js 22.23.5 com Debian 13 slim, removendo a dependência do BusyBox presente na base Alpine.",
      "Ferramentas de desenvolvimento também foram corrigidas, incluindo Vitest 4.1.12 e dependências transitivas de lint.",
    ],
  },
  {
    version: "0.32.1",
    releasedAt: "2026-11-30",
    title: "Conta mais clara no relatório do evento",
    summary:
      "Entenda os custos, pagamentos e créditos de cada pessoa no PDF do evento, com o resultado em destaque.",
    highlights: [
      "Cada componente aparece em sua própria linha, com + para custos e reembolsos recebidos e − para compras pagas, pagamentos e créditos do Fundão.",
      "O resultado informa Falta pagar, Tem a receber ou Quitado, sem depender de saldo positivo ou negativo.",
      "O resumo distingue valores que faltam receber dos participantes e reembolsar a eles; o histórico identifica pagamentos à organização e reembolsos à pessoa.",
      "Cálculos e valores preservados no fechamento permanecem iguais.",
    ],
  },
  {
    version: "0.32.0",
    releasedAt: "2026-11-30",
    title: "Conclusão de eventos e PDF para conferência",
    summary:
      "Conclua o evento para conferir o PDF e mantenha a conta aberta até terminar os pagamentos e reembolsos.",
    highlights: [
      "Criadores e administradores podem concluir eventos publicados pelo botão Concluir evento, com confirmação.",
      "O PDF fica disponível para todos os membros mesmo com valores pendentes, identificando a conta aberta como provisória.",
      "Pagamentos e reembolsos continuam disponíveis após a conclusão; o fechamento da conta exige todos os saldos zerados.",
      "Dados e presenças são preservados, e novas respostas, edição e cancelamento do evento ficam bloqueados.",
      "Concluir não fecha automaticamente listas, rateios ou votações vinculadas.",
    ],
  },
  {
    version: "0.31.1",
    releasedAt: "2026-11-29",
    title: "Compras por pessoa nos relatórios",
    summary:
      "O PDF do rateio organiza as compras por pessoa, com seus itens e o total comprado ao final de cada grupo.",
    highlights: [
      "Cada comprador tem um bloco com seus itens, valores, datas e Total comprado em destaque.",
      "O relatório do evento usa o mesmo agrupamento nos rateios vinculados.",
      "Compradores com o mesmo nome permanecem separados, preservando nomes e valores do fechamento.",
    ],
  },
  {
    version: "0.31.0",
    releasedAt: "2026-11-19",
    title: "Importação de opções por TXT",
    summary:
      "Monte votações a partir de um arquivo de texto, com uma opção por linha e prévia antes de confirmar.",
    highlights: [
      "Escolhas simples, múltiplas e cada pergunta agrupada podem receber opções de um TXT UTF-8, com modelo pronto para baixar.",
      "Votações de datas aceitam uma data AAAA-MM-DD por linha e permitem revisar as datas importadas antes de publicar.",
      "A prévia valida formato, repetições e limites, preservando as opções e fotos já preenchidas.",
      "Votações abertas também aceitam importação conforme as permissões de sugestões, sem alterar votos ou álbuns existentes.",
      "Importações publicadas são atômicas: qualquer erro desfaz o lote inteiro, inclusive em adições concorrentes.",
    ],
  },
  {
    version: "0.30.1",
    releasedAt: "2026-11-18",
    title: "Conferência rápida nas listas em PDF",
    summary:
      "Confira todos os itens logo no início do relatório, antes da divisão por responsável.",
    highlights: [
      "A seção Conferência rápida mostra somente nomes e quantidades, como Bolo (2), Leite (1), Frango.",
      "Quantidades livres são preservadas e o resumo por pessoa ou casal e as observações continuam nas seções seguintes.",
      "A conferência também aparece nas listas incluídas no relatório do evento.",
    ],
  },
  {
    version: "0.30.0",
    releasedAt: "2026-11-18",
    title: "Relatórios em PDF",
    summary:
      "Exporte listas, rateios e eventos com um resumo inicial e o detalhamento dos combinados e valores.",
    highlights: [
      "Listas fechadas mostram quem leva o quê por pessoa ou casal, com quantidades, observações e indicação de levado, a levar ou a combinar.",
      "Rateios fechados incluem cotas, compras, pagadores, saldos e divisão por período, preservando os valores do fechamento.",
      "Eventos concluídos ou com conta fechada reúnem presenças informadas, financeiro e todas as listas e rateios vinculados.",
      "Os relatórios distinguem dados provisórios e valores fechados, sem duplicar as orientações de acerto centralizadas no evento.",
      "PDFs incluem data de emissão, fontes incorporadas e páginas numeradas, com download protegido pelo acesso à comunidade.",
    ],
  },
  {
    version: "0.29.0",
    releasedAt: "2026-10-27",
    title: "Rateio por dias e noites",
    summary:
      "Divida o custo de cada período entre quem participa e aplique despesas ao evento inteiro, a um dia ou a pessoas selecionadas.",
    highlights: [
      "Eventos permitem escolher divisão igual, por dia ou por noite, com prévia dos valores por pessoa e seleção de participantes em cada período.",
      "Presenças parciais ajudam a sugerir os participantes dos dias; a organização revisa as pernoites sem alterar as confirmações de presença.",
      "Rateios vinculados podem acompanhar os períodos do evento, usar um dia específico ou manter uma seleção própria de pessoas.",
      "Quem adiantou uma compra recebe crédito integral, mesmo quando não participa daquela despesa.",
      "Períodos com custo sem participantes geram pendências antes do acerto; pagamentos e créditos do Fundão continuam preservados.",
      "O fechamento preserva cotas e detalhamento por período, e a conta fechada bloqueia alterações financeiras nos rateios vinculados até reabrir.",
    ],
  },
  {
    version: "0.28.0",
    releasedAt: "2026-10-27",
    title: "Votações vinculadas a eventos",
    summary:
      "Reúna as decisões de cada passeio na página do evento, mantendo a opção de criar votações independentes.",
    highlights: [
      "Todos os tipos de votação podem ser associados opcionalmente a um evento da mesma comunidade.",
      "A página do evento permite criar uma votação com o vínculo pré-selecionado e consultar suas votações abertas e encerradas.",
      "Criadores e administradores podem trocar ou remover o evento relacionado enquanto a votação estiver aberta, preservando votos, perguntas e álbuns.",
      "Filtros e paginação mantêm o evento selecionado, e todos os membros da comunidade continuam podendo votar independentemente do RSVP.",
      "Excluir um evento preserva suas votações e respostas, removendo apenas o vínculo.",
    ],
  },
  {
    version: "0.27.0",
    releasedAt: "2026-10-27",
    title: "Listas e votações colaborativas",
    summary:
      "Organize quem leva o quê nos encontros e reúna várias decisões em uma votação com sugestões da turma.",
    highlights: [
      "Listas podem existir sozinhas ou vinculadas a eventos, com itens, quantidades, observações e responsáveis por pessoa, casal ou grupo.",
      "Cada membro pode assumir itens livres com Eu levo, liberar suas contribuições e marcar o que já foi levado.",
      "A visualização por responsável facilita conferir os combinados; organizadores podem fechar e reabrir as listas.",
      "Criadores podem habilitar ou desabilitar sugestões de novas opções pelos membros enquanto a votação estiver aberta.",
      "O novo tipo Várias perguntas reúne escolhas como Almoço e Jantar, com escolha única ou múltipla e resultados independentes em cada pergunta.",
      "Novas alternativas e reaberturas preservam os votos e álbuns já publicados.",
    ],
  },
  {
    version: "0.26.0",
    releasedAt: "2026-10-26",
    title: "Respostas de eventos pela administração",
    summary:
      "Administradores agora podem registrar e corrigir a participação nos eventos em nome dos membros.",
    highlights: [
      "Owners e administradores podem escolher entre Vou, Talvez e Não vou para qualquer membro da comunidade.",
      "Pessoas que ainda não responderam também aparecem no novo painel de gerenciamento do evento.",
      "Dias específicos são preservados ao alternar entre Vou e Talvez e removidos ao marcar Não vou.",
      "As permissões, o estado do evento e a disponibilidade da opção Talvez continuam protegidos no servidor.",
    ],
  },
  {
    version: "0.25.1",
    releasedAt: "2026-10-25",
    title: "Atualização de segurança",
    summary:
      "Dependências do aplicativo e pacotes da imagem Docker foram atualizados para versões corrigidas.",
    highlights: [
      "Next.js foi atualizado para 15.5.28, corrigindo vulnerabilidades críticas e de alta severidade.",
      "Zod e Nodemailer receberam as correções de segurança mais recentes.",
      "A imagem Docker agora atualiza os pacotes Alpine e exige a versão corrigida do musl durante o build.",
    ],
  },
  {
    version: "0.25.0",
    releasedAt: "2026-10-25",
    title: "Votações podem ser reabertas",
    summary:
      "Votações encerradas recentemente agora podem receber uma nova rodada de respostas sem perder o histórico.",
    highlights: [
      "Criadores e administradores podem reabrir uma votação durante os 15 dias seguintes ao encerramento.",
      "A nova rodada pode durar de 1 a 15 dias e recebe um prazo de encerramento automático.",
      "Opções, álbuns, participantes e votos já registrados são preservados na reabertura.",
      "Votações antigas permanecem protegidas para consulta depois que a janela de reabertura expira.",
    ],
  },
  {
    version: "0.24.0",
    releasedAt: "2026-10-19",
    title: "Álbuns editáveis nas votações",
    summary:
      "As fotos das opções agora podem ser administradas mesmo depois que a votação foi publicada.",
    highlights: [
      "Criadores e administradores podem adicionar novas fotos a cada opção enquanto a votação estiver aberta.",
      "Fotos adicionadas por engano podem ser removidas sem apagar a opção nem afetar os votos já recebidos.",
      "Os limites de seis fotos por opção e 30 MB por votação continuam protegidos, inclusive em envios simultâneos.",
      "O servidor não interrompe mais o formulário depois dos primeiros 10 MB de fotos.",
      "O limite global agora acompanha os 32 MB aceitos pelas votações e demais uploads do sistema.",
      "Formulários realmente corrompidos recebem uma orientação clara para selecionar os arquivos novamente.",
    ],
  },
  {
    version: "0.23.2",
    releasedAt: "2026-10-14",
    title: "IA mais rápida e precisa",
    summary:
      "O assistente agora seleciona somente as informações relacionadas à pergunta e interpreta melhor as confirmações de eventos.",
    highlights: [
      "Perguntas sobre eventos não carregam mais calendários, votações, comunicados e desafios sem necessidade.",
      "As confirmações ficam separadas entre quem vai, talvez vá, não vai e ainda não respondeu.",
      "O modelo permanece aquecido por mais tempo para reduzir a demora nas próximas perguntas.",
      "O teste administrativo agora executa uma resposta real e informa erros mais úteis do Ollama.",
    ],
  },
  {
    version: "0.23.1",
    releasedAt: "2026-10-14",
    title: "Atualização de segurança da imagem",
    summary:
      "A imagem Docker recebeu a correção disponível para a biblioteca de compactação do sistema.",
    highlights: [
      "A base Node/Alpine agora usa uma versão explícita para tornar novas construções mais previsíveis.",
      "Todos os estágios da imagem exigem zlib 1.3.2-r1 ou mais recente, corrigindo a CVE-2026-85091.",
      "O build é interrompido automaticamente se o pacote seguro não estiver disponível.",
    ],
  },
  {
    version: "0.23.0",
    releasedAt: "2026-10-14",
    title: "Assistente contextual da comunidade",
    summary:
      "Cada comunidade agora pode usar uma IA local para consultar sua própria agenda e informações importantes.",
    highlights: [
      "Owners e administradores escolhem o modelo do Ollama, o nome do assistente e as fontes permitidas.",
      "O assistente consulta eventos, disponibilidade, votações, comunicados e desafios da própria comunidade.",
      "Cada membro mantém conversas privadas, com histórico que pode abrir novamente ou excluir quando quiser.",
      "Dados financeiros, e-mails, credenciais, fotos e conteúdos de outras comunidades ficam fora do contexto.",
      "A nova área Assistente IA também pode ser acessada pelo menu e pelo painel inicial da comunidade.",
    ],
  },
  {
    version: "0.22.0",
    releasedAt: "2026-10-13",
    title: "Fundão da comunidade",
    summary:
      "A comunidade agora pode guardar contribuições mensais e usar o crédito nos próximos passeios.",
    highlights: [
      "Cada membro registra seus depósitos e acompanha o próprio saldo positivo.",
      "Administradores confirmam ou recusam depósitos antes que eles entrem no caixa.",
      "A página exibe chave, código Copia e Cola e QR Code PIX privados para os membros.",
      "O crédito pode ser aplicado a eventos, aparece como abatimento na conta e explica quando não há dívida pendente.",
      "O histórico preserva aprovações, recusas, usos e anulações para facilitar a conferência.",
    ],
  },
  {
    version: "0.21.0",
    releasedAt: "2026-10-11",
    title: "Apresentações nas salas de voz",
    summary:
      "As conversas ao vivo agora também permitem apresentar uma tela, janela ou aba para a comunidade.",
    highlights: [
      "Compartilhe uma tela, janela ou aba usando o seletor seguro do navegador.",
      "Inclua o áudio da apresentação quando o navegador e o conteúdo escolhido oferecerem suporte.",
      "Acompanhe a apresentação em destaque ou abra o conteúdo em tela cheia.",
      "Uma pessoa apresenta por vez, e a sala identifica claramente quem está compartilhando.",
      "Câmera e gravação continuam desativadas para preservar a privacidade da comunidade.",
    ],
  },
  {
    version: "0.20.0",
    releasedAt: "2026-10-09",
    title: "Salas de voz da comunidade",
    summary:
      "O Juntaê agora reúne a turma em canais privados de voz integrados à área de Comunicação.",
    highlights: [
      "Todos os membros podem entrar em salas de voz exclusivas da própria comunidade.",
      "Owners e administradores organizam canais permanentes, descrições e limites de participantes.",
      "As chamadas começam com o microfone desligado e oferecem controles de áudio, dispositivo e indicador de quem está falando.",
      "A presença ao vivo mostra quantas pessoas estão em cada sala sem gravar ou armazenar as conversas.",
      "A integração usa um servidor LiveKit externo com acesso temporário e restrito a cada sala.",
    ],
  },
  {
    version: "0.19.0",
    releasedAt: "2026-09-27",
    title: "Arena dos Campeões completa",
    summary:
      "A Arena evoluiu para uma campanha jogável, com combate, economia, expedições, Refúgio e PvP.",
    highlights: [
      "Enfrente duelos táticos em turnos, com movimentação lateral, animações, sons e efeitos visuais para cada ação.",
      "Evolua até o nível 60 em ligas progressivas, enfrente adversários variados e revisite a liga anterior para se preparar.",
      "Compre armas e armaduras nos Mercadores, equipe os itens no gladiador e descubra novos conjuntos a cada cinco níveis.",
      "Realize treinos e expedições com duração real para receber experiência, moedas e pontos de Refúgio, incluindo incidentes temporários.",
      "Desenvolva o Refúgio por dez estágios e adquira melhorias visuais e defensivas para o Acampamento.",
      "Ataque Refúgios de outros gladiadores em incursões PvP automáticas, com saque, experiência, ferimentos e notificações.",
      "Alvos PvP preservam seus atributos secretos, enquanto o Refúgio contribui para a defesa contra invasores.",
      "Derrotas a partir da Liga 6 reduzem a fama até -1; fama negativa aplica e comunica penalidades de energia e precisão.",
      "Acompanhe rankings, histórico, conquistas e reinicie o personagem quando quiser começar uma nova jornada.",
    ],
  },
  {
    version: "0.18.0",
    releasedAt: "2026-09-24",
    title: "Arena dos Campeões e recuperação de senha",
    summary:
      "Comece sua jornada como gladiador e recupere o acesso à conta com segurança por e-mail.",
    highlights: [
      "A Arena dos Campeões estreia com criação e personalização de gladiadores por comunidade.",
      "Distribua pontos entre sete atributos e acompanhe nível, experiência, moedas, fama e histórico de vitórias.",
      "Conheça a vila da Arena, com ficha do personagem, inventário e os futuros destinos da campanha.",
      "A tela de login agora oferece recuperação de senha por um link seguro enviado por e-mail.",
      "Os links expiram em 30 minutos, funcionam uma única vez e pedidos novos invalidam os anteriores.",
      "Ao redefinir a senha, as sessões antigas da conta são encerradas automaticamente.",
    ],
  },
  {
    version: "0.17.2",
    releasedAt: "2026-09-23",
    title: "Salas abertas sempre atualizadas",
    summary: "A área de jogos agora acompanha automaticamente as salas disponíveis.",
    highlights: [
      "Salas criadas, ocupadas ou encerradas aparecem na listagem sem recarregar a página.",
      "A atualização acontece a cada poucos segundos enquanto a aba está visível e imediatamente ao retornar.",
      "Falhas temporárias de conexão preservam a última lista disponível e informam a tentativa de reconexão.",
    ],
  },
  {
    version: "0.17.1",
    releasedAt: "2026-09-23",
    title: "Mais estabilidade na publicação",
    summary:
      "A atualização reforça a confiabilidade dos fluxos principais antes de cada publicação.",
    highlights: [
      "As verificações automáticas de jogos, desafios, contas e eventos ficaram mais estáveis.",
      "O login dos cenários de validação agora permanece isolado e não interfere em outros testes.",
      "A pré-visualização de fotos locais nos treinos voltou a funcionar com a política de segurança do aplicativo.",
    ],
  },
  {
    version: "0.17.0",
    releasedAt: "2026-09-22",
    title: "Stop da Turma",
    summary: "O clássico jogo de categorias chegou às salas da comunidade.",
    highlights: [
      "Crie salas para 2 a 10 pessoas e escolha entre 4 e 10 rodadas.",
      "Personalize o tempo, as letras sorteáveis e uma lista com pelo menos oito categorias.",
      "Respostas ficam escondidas durante a rodada e o primeiro a terminar pode apertar STOP.",
      "Se ninguém apertar STOP, todos recebem dez segundos extras antes da revisão.",
      "As configurações ficam dentro da sala, e a revisão avança a categoria automaticamente a cada 20 segundos.",
      "Categorias sem nenhuma resposta avançam em 10 segundos para manter a partida dinâmica.",
      "A turma decide por maioria quais respostas são inválidas.",
      "Cada resposta válida vale um ponto, com resultado final e rankings semanal e mensal.",
      "Cada pessoa ocupa apenas uma sala aberta e sai automaticamente ao navegar para outra tela.",
      "A espera identifica o anfitrião e mostra claramente quem está pronto ou aguardando.",
    ],
  },
  {
    version: "0.16.2",
    releasedAt: "2026-09-22",
    title: "Colisões mais naturais na torre",
    summary: "A construção ficou mais legível e blocos rejeitados agora reagem ao impacto.",
    highlights: [
      "A câmera ficou mais distante e mostra blocos, torre e pêndulo em uma escala menor.",
      "Blocos que acertam uma ponta ricocheteiam antes de consumir a vida.",
      "Quedas também colidem com andares inferiores em vez de atravessar a construção.",
      "Impactos repetidos ganham força lateral para afastar o bloco da torre naturalmente.",
    ],
  },
  {
    version: "0.16.1",
    releasedAt: "2026-09-22",
    title: "Arcades mais desafiadores",
    summary: "A progressão de dificuldade ficou mais longa e perceptível nos dois arcades solo.",
    highlights: [
      "A câmera da Torre em Equilíbrio ficou mais aberta e o pêndulo agora fica mais distante do encaixe.",
      "O pêndulo alterna o lado inicial, acelera mais e transfere progressivamente mais movimento ao bloco.",
      "Os blocos ficam menores por mais tempo, exigindo mais precisão nos andares altos.",
      "No Salto dos Sinos, a redução dos sinos acontece de forma mais gradual e alcança novos níveis.",
      "O balanço, a velocidade e a distância vertical dos sinos continuam aumentando durante a subida.",
    ],
  },
  {
    version: "0.16.0",
    releasedAt: "2026-09-22",
    title: "Torre em Equilíbrio",
    summary: "O catálogo ganhou um arcade solo de precisão, altura e equilíbrio.",
    highlights: [
      "Solte blocos de um pêndulo e construa a torre mais alta que conseguir.",
      "Encaixes desalinhados fazem a torre inclinar e balançar sem derrubá-la imediatamente.",
      "O centro de massa decide se cada novo andar permanece apoiado ou consome uma das três vidas.",
      "A oscilação acelera com a altura e cada novo andar vale progressivamente mais pontos.",
      "Resultados validados alimentam rankings semanais e mensais exclusivos da comunidade.",
    ],
  },
  {
    version: "0.15.0",
    releasedAt: "2026-09-21",
    title: "Salto dos Sinos",
    summary: "O Juntaê ganhou seu primeiro arcade solo, com recordes compartilhados pela turma.",
    highlights: [
      "Controle um coelho pelo mouse, toque ou teclado e salte automaticamente de sino em sino.",
      "A subida é infinita, os sinos ficam menores e cada novo pouso vale mais pontos.",
      "Uma queda encerra a tentativa e salva o resultado nos rankings semanal e mensal.",
      "Pontuações são recalculadas no servidor e passam por validações de duração e altura.",
      "Arte, animação e sons foram criados especialmente para o Juntaê.",
    ],
  },
  {
    version: "0.14.0",
    releasedAt: "2026-09-21",
    title: "Jogo da forca entre amigos",
    summary: "As salas de jogos ganharam uma disputa de palavras para até cinco pessoas.",
    highlights: [
      "Crie partidas de forca para 2 a 5 jogadores e escolha quantas palavras serão disputadas.",
      "A ordem dos turnos e o mestre de cada palavra são sorteados automaticamente.",
      "Arrisque uma letra ou a palavra inteira enquanto o boneco é desenhado em até dez erros.",
      "Cada palavra correta vale um ponto, com placar da partida e rankings semanal e mensal.",
      "A palavra secreta permanece protegida até o encerramento da rodada.",
    ],
  },
  {
    version: "0.13.1",
    releasedAt: "2026-09-21",
    title: "Salas de jogos mais rápidas",
    summary: "Entrar, jogar e sair de uma sala ficou mais direto e responsivo.",
    highlights: [
      "Abrir uma sala agora ocupa automaticamente a vaga disponível.",
      "As jogadas aparecem mais rapidamente para o adversário durante a partida.",
      "Sair da sala retorna à página de jogos, e salas vazias desaparecem da listagem.",
      "Partidas de salas arquivadas continuam preservadas nos rankings.",
    ],
  },
  {
    version: "0.13.0",
    releasedAt: "2026-09-21",
    title: "Jogos entre amigos",
    summary: "A comunidade ganhou salas de minigames e rankings para brincar em conjunto.",
    highlights: [
      "O primeiro jogo disponível é o jogo da velha para duas pessoas.",
      "Crie salas, entre em uma vaga e marque pronto para a partida começar automaticamente.",
      "Turnos, vitórias, empates e desistências são registrados com segurança no histórico.",
      "Escolha entre alternar ou sortear quem começa cada rodada.",
      "Rankings semanais e mensais mostram quem acumulou mais vitórias na comunidade.",
    ],
  },
  {
    version: "0.12.0",
    releasedAt: "2026-09-20",
    title: "E-mail próprio para cada comunidade",
    summary:
      "Cada grupo agora pode configurar seu próprio Gmail ou servidor SMTP sem compartilhar credenciais.",
    highlights: [
      "Owners cadastram o remetente e validam a configuração enviando um e-mail de teste.",
      "Convites podem ser enviados por e-mail por owners e administradores, sem vincular o link ao endereço.",
      "Comunicados aceitam títulos, listas, negrito e links, com opção de envio individual para todos os membros.",
      "O owner escolhe separadamente se o grupo permite e-mails de convite e de comunicado.",
      "Senhas ficam criptografadas e servidores internos são bloqueados para proteger a instalação.",
    ],
  },
  {
    version: "0.11.0",
    releasedAt: "2026-09-20",
    title: "Comunicação da comunidade",
    summary:
      "Cada comunidade ganhou um feed privado para compartilhar novidades e manter a conversa organizada.",
    highlights: [
      "Todos os membros podem publicar textos, imagens e vídeos e conversar nos comentários.",
      "Reações rápidas ajudam a turma a responder; owners e administradores podem destacar comunicados gerais.",
      "O dashboard mostra uma conversa em alta e toda mídia continua protegida para membros da comunidade.",
    ],
  },
  {
    version: "0.10.1",
    releasedAt: "2026-09-20",
    title: "Último acesso dos membros",
    summary: "Administradores agora conseguem consultar quando cada membro acessou o Juntaê.",
    highlights: [
      "A página de membros mostra a data e o horário do último login para owners e administradores.",
      "Membros comuns não recebem essa informação, preservando a visibilidade administrativa.",
      "Contas antigas passam a mostrar o horário após o próximo acesso.",
    ],
  },
  {
    version: "0.10.0",
    releasedAt: "2026-09-15",
    title: "Eventos no calendário da comunidade",
    summary:
      "Agora os eventos aparecem diretamente nos dias correspondentes do calendário do grupo.",
    highlights: [
      "Eventos de um ou vários dias aparecem nas datas corretas, respeitando o fuso horário do evento.",
      "As cores mostram rapidamente sua resposta: Vou, Talvez, Não vou ou Sem resposta.",
      "Ao abrir o dia, você pode consultar o evento e alterar sua resposta diretamente.",
    ],
  },
  {
    version: "0.9.0",
    releasedAt: "2026-09-15",
    title: "Parcelas e créditos na conta do evento",
    summary:
      "A organização agora pode registrar pagamentos antecipados e várias parcelas por pessoa.",
    highlights: [
      "Registre vários pagamentos recebidos do mesmo participante, inclusive antes de existir uma dívida.",
      "Valores pagos além da cota ficam como crédito a favor e podem ser reembolsados depois.",
      "O histórico mantém cada lançamento, observação, autor, data e eventual anulação.",
    ],
  },
  {
    version: "0.8.3",
    releasedAt: "2026-09-14",
    title: "Build Docker final corrigido",
    summary: "A imagem final agora gera o Prisma antes de remover as ferramentas de build.",
    highlights: [
      "A geração do Prisma no estágio final não depende mais do npm global removido.",
      "A imagem continua preparada para a correção das vulnerabilidades de segurança do npm.",
    ],
  },
  {
    version: "0.8.2",
    releasedAt: "2026-09-13",
    title: "Build Docker corrigido",
    summary: "A imagem de produção agora conclui o build sem depender do npm global no runtime.",
    highlights: [
      "A geração do Prisma no estágio final usa diretamente o executável instalado no projeto.",
      "A imagem continua sem o npm global e mantém a correção das vulnerabilidades de segurança.",
    ],
  },
  {
    version: "0.8.1",
    releasedAt: "2026-09-13",
    title: "Correções de segurança do container",
    summary:
      "Atualizamos a imagem de produção para reduzir a superfície de vulnerabilidades conhecidas.",
    highlights: [
      "O container final não inclui mais o npm global, que não é necessário para executar o aplicativo.",
      "As migrações continuam sendo executadas pelo Prisma instalado no próprio projeto.",
    ],
  },
  {
    version: "0.8.0",
    releasedAt: "2026-09-13",
    title: "Desafios fitness (Beta)",
    summary: "Crie desafios fitness, registre treinos e acompanhe a evolução da turma.",
    highlights: [
      "Novo espaço Desafios: combine datas, regras e comparação por pontos, tempo ou distância.",
      "Membros podem entrar e sair dos desafios; o combinado fica protegido após a primeira inscrição.",
      "Publique treinos com fotos, acompanhe o feed e compare os resultados no ranking por pontos, tempo ou distância.",
      "Defina limites diários, duração mínima e exigência de foto; cada pessoa pode remover um treino lançado errado.",
      "As fotos podem ser ampliadas, ficam privadas na comunidade e têm metadados como GPS removidos.",
      "Organizadores podem desconsiderar ou restabelecer treinos, sempre explicando o motivo no histórico do desafio.",
      "Após o último dia, consolide o resultado final para preservar nomes, pontuações e posições definitivamente.",
      "Escolha quais modalidades esportivas valem no desafio, crie modalidades próprias e defina os pontos de cada uma.",
      "Defina pontos fixos por treino ou pontos por métricas, como 5 pontos a cada 3 minutos ou 3 pontos a cada quilômetro.",
      "A pontuação por métrica agora é proporcional e pode usar uma casa decimal, sem descartar frações do treino.",
    ],
  },
  {
    version: "0.7.0",
    releasedAt: "2026-09-12",
    title: "Conta e pagamentos do evento",
    summary: "Ficou mais simples controlar os valores de um passeio do começo ao acerto final.",
    highlights: [
      "Controle opcional que soma o custo do evento e os rateios, descontando as compras já pagas.",
      "Veja quem está quitado, quem ainda precisa pagar e quem tem dinheiro a receber.",
      "Organizadores e administradores podem registrar parcelas e reembolsos, com histórico dos acertos.",
      "Feche a conta após quitar os saldos e preserve os valores finais; reabra quando precisar recalcular.",
    ],
  },
  {
    version: "0.6.0",
    releasedAt: "2026-09-08",
    title: "Navegação e calendário mais claros",
    summary: "Pequenos ajustes visuais ajudam a entender a agenda e circular pelo aplicativo.",
    highlights: [
      "O resumo do dia inteiro ganhou mais destaque que os períodos de manhã, tarde e noite.",
      "A página Sobre mantém o menu da conta para quem já está conectado.",
      "Ao abrir Sobre dentro de uma comunidade, é possível voltar diretamente para ela.",
      "Visitantes continuam vendo uma navegação pública simples, agora com acesso direto ao login.",
    ],
  },
  {
    version: "0.5.0",
    releasedAt: "2026-09-08",
    title: "Álbuns nas opções de votação",
    summary: "Agora dá para comparar lugares e passeios usando várias fotos em cada alternativa.",
    highlights: [
      "Cada opção de votação pode receber até seis fotos.",
      "As fotos podem ser ampliadas em tela cheia e navegadas por toque, botões ou teclado.",
      "As fotos ficam privadas e acessíveis somente aos membros da comunidade.",
      "Arquivos inválidos ou grandes demais são bloqueados antes da publicação.",
    ],
  },
  {
    version: "0.4.0",
    releasedAt: "2026-09-08",
    title: "Votações visuais e eventos flexíveis",
    summary: "Ficou mais fácil comparar lugares e participar apenas de alguns dias de uma viagem.",
    highlights: [
      "Opções de votação agora podem ter foto, descrição, página web e local.",
      "O organizador pode decidir se o evento aceita a resposta “Talvez”.",
      "Eventos com vários dias podem permitir que cada pessoa escolha exatamente quando participará.",
      "A lista de participantes mostra os dias escolhidos por cada pessoa.",
    ],
  },
  {
    version: "0.3.0",
    releasedAt: "2026-09-06",
    title: "Escalas com horário de trabalho",
    summary: "O calendário agora entende em quais horas cada pessoa está trabalhando ou livre.",
    highlights: [
      "Escalas podem informar o início e o fim do turno com precisão de minutos.",
      "O tempo fora do expediente passa a contar como livre no período consultado.",
      "Plantões noturnos, como 19h–7h, continuam corretamente no dia seguinte.",
      "O calendário geral compara dia inteiro, manhã, tarde e noite e informa os horários livres de cada pessoa.",
      "Escalas antigas continuam funcionando sem exigir alteração.",
    ],
  },
  {
    version: "0.2.0",
    releasedAt: "2026-09-04",
    title: "Folgas, feriados e rateios",
    summary: "Mais recursos para organizar a rotina e acertar as despesas dos encontros.",
    highlights: [
      "Feriados agora aparecem nos calendários da comunidade.",
      "Cada pessoa pode registrar folgas extras, inclusive em escalas 12×36.",
      "Novo rateio com vários compradores e cálculo automático de quem paga quem.",
      "Nova página Sobre com informações do projeto e histórico de versões.",
    ],
  },
  {
    version: "0.1.3",
    releasedAt: "2026-09-03",
    title: "Cadastros e custos mais claros",
    summary: "Pequenas melhorias para evitar erros e facilitar a organização de eventos.",
    highlights: [
      "O cadastro passou a pedir a confirmação da senha.",
      "Eventos com custo mostram o valor estimado por pessoa confirmada.",
    ],
  },
  {
    version: "0.1.2",
    releasedAt: "2026-09-03",
    title: "Entrada somente por convite",
    summary: "A instalação ficou privada para as pessoas escolhidas pela comunidade.",
    highlights: [
      "Novas contas precisam de um convite criado por administrador.",
      "A primeira conta da instalação é protegida por um código secreto.",
      "Qualquer pessoa cadastrada ainda pode criar sua própria comunidade.",
    ],
  },
  {
    version: "0.1.1",
    releasedAt: "2026-09-03",
    title: "Publicação mais confiável",
    summary: "A entrega pelo GitHub e pelo Docker ficou mais estável.",
    highlights: [
      "Builds separados para computadores e servidores Intel/AMD e ARM.",
      "Melhorias no fluxo automático de testes e publicação da imagem Docker.",
    ],
  },
  {
    version: "0.1.0",
    releasedAt: "2026-09-03",
    title: "Primeira versão do Juntaê",
    summary: "A base para organizar comunidades, agendas e encontros em um só lugar.",
    highlights: [
      "Comunidades, membros, perfis e autenticação.",
      "Escalas, calendários e cálculo das melhores datas.",
      "Eventos, confirmações de presença e votações.",
      "Dashboard, sorteios e quatro opções de tema visual.",
    ],
  },
];
