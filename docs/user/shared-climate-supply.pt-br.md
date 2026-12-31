<a id="shared-climate-supply"></a>
# Fornecimento de climatização compartilhado
<!-- velair-docs:start -->
Traduções: [Original em inglês](shared-climate-supply.md) · [Español](shared-climate-supply.es.md) · [Français](shared-climate-supply.fr.md) · [Deutsch](shared-climate-supply.de.md) · [Italiano](shared-climate-supply.it.md) · [Nederlands](shared-climate-supply.nl.md) · [Polski](shared-climate-supply.pl.md) · [Português (Brasil)](shared-climate-supply.pt-br.md) · [Português (Portugal)](shared-climate-supply.pt-pt.md) · [Русский](shared-climate-supply.ru.md) · [Status das traduções](../translation-status.md)

<details>
<summary>Status desta tradução</summary>

| Informação | Status |
| --- | --- |
| Versão de referência | 1.9.3-beta.19 |
| Última sincronização | 2026-12-24 |
| Revisão linguística | Tradução assistida por IA |
| Em relação ao original | Sincronizada com o original em inglês. |

</details>

---
<!-- velair-docs:end -->

O fornecimento de climatização compartilhado controla um `switch` comum, como
um relé de solicitação da caldeira, de acordo com a demanda dos termostatos
associados. O Velair pode estimar a demanda pela temperatura dos cômodos ou
usar a atividade informada pelos termostatos. Ative o fornecimento em
**Controle do fornecimento** quando a configuração estiver pronta.

<a id="configure-a-supply"></a>
## Configurar um fornecimento

Abra **Controle do fornecimento** no painel do Velair e escolhe **Adicionar
fornecimento**. Selecione um elemento da lista para editar os detalhes ao lado,
ou abaixo em uma tela estreita. Sem fornecimentos, o convite inicial oferece a
mesma ação. A lista **Fornecimentos compartilhados** representa circuitos de
aquecimento ou resfriamento controlados, separados de agrupamentos gerais de
termostatos.

Use **Subir** e **Mover para baixo** ao lado dos fornecimentos salvos para organizar esta lista. O seletor de fornecimento no editor do cartão usa a mesma ordem. Mover um fornecimento salva sua posição independentemente de edições pendentes e preserva a configuração salva do controle automático. Consulte [Ordem das bibliotecas](usage.pt-br.md#library-order).

Defina o **Nome do fornecimento**, escolhe um interruptor existente e a
**Finalidade do fornecimento** (Aquecimento ou Resfriamento), e seleciona os
termostatos gerenciados alimentados por esse circuito. Cada interruptor só pode
pertencer a um fornecimento. Os interruptores de controle do próprio Velair não
podem ser usados como saídas.

A finalidade descreve o que o equipamento fornece. Não altera os modos HVAC dos
termostatos: uma fonte de aquecimento só responde à demanda de calor; uma fonte
de resfriamento só responde à demanda de frio.

Cada elemento da lista identifica a finalidade, o número de termostatos, o
interruptor escolhido e o estado salvo do controle automático. Edite nome,
interruptor e finalidade diretamente no resumo superior, junto do controle de
ativação. Cada configuração aparece uma única vez; não existe
uma seção separada de configurações do fornecimento. **Estado do interruptor** é o
estado observado da entidade; o resumo da lista descreve a configuração salva.
O interruptor de ativação só altera um rascunho até salvar: pode aparecer
ativado enquanto a lista ainda indica Desativado. A demanda não é avaliada com
o controle desativado ou suspenso. Os botões de informação explicam estas
diferenças, o controle exclusivo, a finalidade e os tempos sem alongar o formulário.

Use **Remover fornecimento**, o ícone de lixeira na lista, para remover um elemento.
A remoção também só se aplica ao salvar. Expanda **Opções de temporização**,
**Demanda e histerese** ou **Termostatos associados** para editar essa parte.
A ajuda ao lado do título da funcionalidade abre um resumo e este guia.
Mudar de fornecimento mantém as alterações não salvas. **Salvar fornecimentos**, na parte inferior do editor,
aplica toda a lista editada, incluindo remoções. A ação permanece visível durante
a edição de um rascunho quando o rodapé está fora da tela.
Continua disponível no estado vazio quando você remove o último fornecimento.
Como em Modelos e Predefinições, não existe botão separado para descartar.
Ao sair da aba com alterações, é pedida confirmação para descartá-las;
ao voltar, volta a lista salva. A navegação aguarda um pedido de salvar
ou retomar em curso.

Restaurar todos os valores editados nos valores salvos elimina o rascunho, permitindo
novamente atualizações em tempo real e **Retomar controle automático**. Alterações
salvas chegam aos outros painéis ligados mesmo sem mudança da demanda.

Defina a **Fonte de demanda** do fornecimento em **Demanda e histerese**.

- **Histerese** é a opção padrão. O Velair compara a temperatura do cômodo com
  a temperatura-alvo para estimar quando solicitar ou interromper o aquecimento
  ou o resfriamento.
- **Atividade do termostato** segue a atividade de aquecimento ou resfriamento
  informada. Escolha esta opção só depois de confirmar que o termostato informa
  **Aquecendo** ou **Refrigerando** com o fornecimento compartilhado ainda desligado.

Por padrão, cada termostato tem a opção **Usar a fonte de demanda do fornecimento** selecionada.
Em **Termostatos associados**, você pode escolher outra fonte. Se o termostato
só informar a demanda depois que o fornecimento ligar, selecione **Usar histerese**
na linha desse termostato.

Para os termostatos que usam **Histerese**, escolha o modo e as diferenças de
temperatura do fornecimento. Cada termostato herda o modo e pode usar valores
numéricos próprios. Na linha do termostato, **Histerese do termostato**
oferece **Usar histerese do fornecimento** e **Valores de histerese personalizados**.
As diferenças personalizadas e os limites efetivos aparecem abaixo da fonte de
demanda do termostato. No modo **Histerese personalizada**, os dois valores
podem ser herdados separadamente. São diferenças de temperatura na unidade
atual do painel. Ao mudar de unidade, elas são convertidas como diferenças
de temperatura. Passar um termostato para **Atividade do termostato** mantém
os valores de histerese salvos para uso posterior.

Os campos numéricos assinalam valores inválidos durante a edição. A histerese tem
de ser finita e não negativa; uma exceção vazia herda o valor do fornecimento.
Não é possível salvar enquanto algum fornecimento tiver números inválidos;
a lista assinala o elemento a corrigir.

Salve explicitamente para aplicar. Ativar o fornecimento dá ao Velair controle
automático exclusivo do interruptor. Evite outras automatizações a controlar
continuamente a mesma saída.

Falhas ao salvar aparecem junto à ação de salvar.
Erros de configuração identificam o fornecimento, o campo e a correção; o Velair
seleciona esse fornecimento, abre a seção e assinala e coloca o foco no campo. Erros do Home
Assistant ou de ligação mantêm a explicação original, sem atribuí-los a outro campo.
Os rascunhos ficam disponíveis para corrigir e tentar novamente, mesmo depois
de remover o último fornecimento.

<a id="live-status"></a>
## Estado ao vivo

Escolha **Estado ao vivo** no cabeçalho de um fornecimento salvo para abrir o monitor somente leitura. Ele usa a configuração salva, mesmo com alterações não salvas no editor. Fornecimentos novos precisam ser salvos antes de abrir o monitor.

O resumo mostra o estado do interruptor informado pelo Home Assistant, o número de termostatos solicitando fornecimento e o estado do controle automático, incluindo esperas de tempo mínimo desligado ou atraso para desligar. Uma solicitação e um interruptor ligado não confirmam aquecimento, resfriamento, abertura de válvula ou fluxo físicos.

Quando o Velair calcula a demanda pela temperatura e há leituras, a linha de temperatura do termostato mostra a leitura atual, a temperatura-alvo efetiva e os limites de início e parada. Uma faixa hachurada com a cor de tema do Room Assist marca o intervalo entre os limites, haja ou não solicitação. Com demanda, uma seta fina colorida vai da leitura atual ao limite de parada: laranja para aquecimento, azul para resfriamento. Indica a direção de temperatura solicitada, não fluxo térmico nem operação física confirmada. Sem demanda, a seta desaparece e o marcador atual é neutro; a faixa estática continua visível. A temperatura aumenta da esquerda para a direita nos dois sentidos. Valores e rótulos ficam visíveis sem passar o mouse, inclusive em telas móveis. Atual e alvo ficam centralizados em suas posições reais; rótulos próximos usam linhas separadas. Cada marcador agrupa a temperatura-limite e a distância com sinal ao alvo, sem tabela separada.

Os rótulos destacam o próximo limite relevante. Durante a demanda, **Para em** identifica a parada. Antes de a leitura ultrapassar o início, esse limite é simplesmente **Limite inferior** no aquecimento ou **Limite superior** no resfriamento. Depois de entrar na faixa de retenção, **Reinicia em** identifica o limite do próximo ciclo. Sem demanda, **Inicia em** fica destacado e o outro limite usa nome neutro. Limites coincidentes compartilham um marcador. Demanda desconhecida permanece neutra, sem presumir solicitação.

Para termostatos que usam **Atividade do termostato**, a linha de temperatura
mostra a leitura atual e a temperatura-alvo ou a faixa informada, quando
disponíveis. Ondas laranja indicam uma solicitação de aquecimento e ondas azuis
indicam uma solicitação de resfriamento. Com o monitor aberto, as ondas pulsam uma
vez ao chegar uma nova solicitação e depois ficam estáticas até que ela termine.
Com a preferência por movimento reduzido, ficam sempre estáticas. O resumo mostra
separadamente o estado observado do interruptor e as esperas aplicáveis. Quando a
atividade não é informada, ela aparece como desconhecida.

Quando o Room Assist controla a demanda, o monitor identifica essa origem e usa seu sensor e limites de controle efetivos, em vez de tratar o alvo corrigido do termostato como alvo do cômodo. A pergunta de ajuda **Por que minha histerese de fornecimento não é usada?** ou **Por que o Room Assist é a fonte de demanda?** explica a prioridade do Room Assist e os ajustes salvos de fornecimento inativos. Só abre ao selecionar e mantém essa escolha durante atualizações. Instruções normais de início/parada não se repetem abaixo do gráfico; dados indisponíveis ou não avaliados continuam explicados. Por exemplo, alvo de conforto de 17 °C com limites de 16 e 18 °C significa início 1 °C abaixo e parada 1 °C acima, mesmo se a distância de início do fornecimento, não usada, for 0,2 °C. Faixas nativas do Room Assist podem usar um só limite: marcadores coincidentes não significam distância zero ao alvo de conforto. Leituras ausentes e demanda não avaliada são explícitas, sem manter uma solicitação anterior como dado atual. Termostatos desligados e fornecimentos desabilitados ou suspensos mantêm leituras atuais disponíveis, sem apresentar alvos ou limites não avaliados.

O monitor recebe atualizações enquanto aberto e encerra a inscrição ao fechar. Mostra as últimas leituras informadas ao Home Assistant; não aumenta a frequência de informes dos dispositivos, não simula temperaturas e não armazena histórico.

<a id="how-estimated-demand-works"></a>
## Como funciona a demanda estimada

Novos fornecimentos no painel usam **Parar no alvo**, com **Histerese de ativação** de **0.3 °C** ou **0.54 °F** e **Histerese de desativação** zero. São diferenças de temperatura equivalentes; os termostatos herdam os valores do fornecimento até escolher valores próprios. Os exemplos abaixo usam valores diferentes para esclarecer cada modo.

Quando a fonte de demanda é **Histerese**, ela define um limite de início e outro de parada.
Entre eles, a demanda anterior mantém-se. Todas as comparações incluem o próprio
limite. Exemplos com alvo de 22 °C:

Os valores de histerese são diferenças de temperatura em relação ao alvo. A histerese de ativação determina o início da demanda. A de desativação define quanto a temperatura deve ultrapassar o alvo, no sentido do aquecimento ou resfriamento, para encerrar a demanda. Parar no alvo usa zero para a desativação. Simétrica aplica o mesmo valor dos dois lados; Histerese personalizada permite ajustar ambos separadamente.

| Modo | Valores | Aquecimento: início / parada | Resfriamento: início / parada |
| --- | --- | --- | --- |
| Parar no alvo (predefinido) | Histerese de ativação 0,5 °C | ≤21,5 / ≥22 °C | ≥22,5 / ≤22 °C |
| Simétrica | Histerese simétrica 0,5 °C de cada lado | ≤21,5 / ≥22,5 °C | ≥22,5 / ≤21,5 °C |
| Histerese personalizada | Histerese de ativação 0,5 °C; Histerese de desativação 0,2 °C | ≤21,5 / ≥22,2 °C | ≥22,5 / ≤21,8 °C |

O gráfico em **Demanda e histerese** acompanha a edição da finalidade, modo e
distâncias. Usa um alvo de exemplo identificado, não o alvo real de um termostato.
As temperaturas aparecem junto dos marcadores de início e fim; os segmentos ligam
cada distância de histerese ao alvo. O eixo identificado da temperatura do cômodo
cresce para a direita. A nota explica que, entre início e parada, uma demanda
existente continua; sem demanda anterior, não começa outra. O aquecimento solicita
fornecimento do lado frio e o resfriamento do lado quente. O gráfico explica a
estimativa, sem simular equipamento ou atrasos. O alvo de exemplo é 22 °C ou 72 °F.
Durante valores vazios, incompletos ou inválidos, um gráfico cinzento sem leituras
mantém a altura da prévia até o valor voltar a ser válido.

**Histerese de ativação** é a diferença de temperatura em relação ao alvo antes de solicitar aquecimento ou resfriamento. **Histerese de desativação** é a diferença além do alvo antes de terminar a solicitação. **Histerese simétrica** aplica a mesma diferença de cada lado do alvo, não a largura total da faixa. **Histerese personalizada** permite definir ativação e desativação separadamente. Ambas aceitam zero; com ambas zero, exatamente no alvo significa sem demanda. Dentro da faixa após reiniciar, mudar o alvo ou a histerese, não se presume nova demanda. Trocar de modo preserva os valores personalizados de parada, que voltam a valer ao retornar à **Histerese personalizada**.

**Parar no alvo** é o ponto de partida recomendado para termostatos comuns.
Simétrica e Personalizada são opções avançadas: o termostato pode fechar a válvula
ou parar o compressor no alvo, antes de atingir o limite de parada além do alvo.
A fonte compartilhada pode continuar solicitada. Estas configurações estimam a demanda;
não alteram os limites próprios do termostato nem forçam a circulação de calor.

Mantenha separados os limites de fornecimentos de aquecimento e resfriamento que
compartilhem um termostato de intervalo. Grandes distâncias de parada podem conservar
demanda de calor quando começa o resfriamento, ou o contrário. Os fornecimentos
agregam de forma independente e não têm interbloqueio entre saídas opostas.
Use interbloqueios adequados no equipamento quando necessário.

A fonte é solicitada se pelo menos um termostato associado tiver demanda válida.
Um termostato desligado ou com direção HVAC incompatível não a solicita, exceto por um pedido válido pendente de [Desligamento do equipamento](#equipment-shutdown) controlado pelo Room Assist. Dados
indisponíveis ou em falta produzem demanda desconhecida; não preservam um pedido
anterior indefinidamente. Outros cômodos válidos continuam a poder solicitar.
Sem nenhum cômodo válido solicitando, o fornecimento pede para desligar após
o atraso configurado.

São usados os alvos atuais dos termostatos, incluindo alterações manuais e alvos aplicados pelo Pré-condicionamento adaptativo ou Retorno planejado. Pausar uma programação não desativa o controle automático do fornecimento. Uma faixa válida usa o limite inferior para aquecimento e o superior para resfriamento por padrão. Para uma faixa fixa de Aquecimento ou Resfriamento com **Alvo de referência** selecionado em **Configurações → Dispositivos de climatização e grupos**, o controle do fornecimento usa o mesmo limite e a direção do modo fixo. Um alvo ambíguo não pode solicitar fornecimento.

<a id="how-thermostat-activity-works"></a>
## Como funciona a atividade do termostato

No Home Assistant, abra **Ferramentas do desenvolvedor → Estados** e localize a
entidade `climate` do termostato. Antes de escolher **Atividade do termostato**,
verifique se o atributo `hvac_action` muda para `heating` ou `cooling`, conforme
a finalidade, enquanto o fornecimento compartilhado ainda está desligado.
Se o termostato só informa a atividade depois que o fornecimento liga, use
outra fonte de demanda para iniciá-lo.

Um termostato disponível, em modo HVAC compatível, solicita fornecimento quando
sua atividade corresponde à finalidade do fornecimento. Em repouso, o termostato
não solicita fornecimento. Quando a atividade não é informada ou não é
reconhecida, a demanda é desconhecida e não gera solicitação. O Velair mantém a
fonte selecionada. Para usar a temperatura, selecione **Usar histerese** na
linha desse termostato. Os demais termostatos continuam podendo solicitar
fornecimento quando sua demanda é válida.

Quando um grupo de cômodo usa **Atividade do termostato**, o Velair verifica o
termostato do grupo designado para receber comandos ou todos os que recebem
comandos, conforme o modo de envio. Qualquer membro com atividade compatível
pode solicitar fornecimento. Se nenhum solicitar e a atividade de um deles for
desconhecida, a demanda do grupo é desconhecida.

<a id="room-assist"></a>
## Room Assist

Um painel informativo azul no início de **Demanda e histerese**, antes do seletor
de modo, explica a prioridade do Room Assist e quando se aplica a histerese.

Quando o Room Assist controla o alvo ativo de um cômodo, o fornecimento compartilhado segue a demanda efetiva confirmada pelo Room Assist, qualquer que seja a fonte configurada. Na regulação normal, a fase `towards_upper` no aquecimento fixo solicita calor, e `towards_lower` no resfriamento fixo solicita resfriamento. O controle de faixa nativa segue sua direção confirmada. Os limites de comutação do Room Assist têm prioridade; a histerese do fornecimento e os ajustes por cômodo não são aplicados novamente.

Durante a preparação antecipada com deslocamento positivo configurado, o Room Assist também inclui a solicitação temporária de aquecimento ou resfriamento da preparação na demanda efetiva. Sua fase habitual de histerese é mantida separadamente. Por exemplo, um objetivo de aquecimento de `21 °C` com margem de preparação de `0.1 °C` pode solicitar calor até `20.9 °C`, mesmo que a fase habitual estivesse em repouso. O resfriamento para `24 °C` faz o equivalente em `24.1 °C`. O alvo temporário do dispositivo não é um novo objetivo do cômodo. Quando o extra termina, o Room Assist retoma a demanda habitual, que pode encerrar ou continuar a solicitação. O fornecimento mantém seus atrasos, tempos mínimos e agregação entre cômodos, sem uma regra separada de preparação.

Só são usadas intenções de controle atuais e confirmadas. Um alvo assistido inválido ou pendente significa demanda desconhecida até haver confirmação válida. Encerrar a preparação também invalida sua solicitação temporária antiga se a restauração do alvo normal falhar.

O alvo corrigido do termostato não é comparado com um sensor ambiente externo. O Room Assist pode parar de solicitar fornecimento mesmo quando o termostato ainda informa o mesmo alvo ajustado.

Sem Room Assist, o fornecimento usa a fonte de demanda configurada. Com
**Histerese**, o desvio de pré-condicionamento pode alterar a temperatura-alvo
do termostato usada para estimar a demanda. Com **Atividade do termostato**, a
solicitação segue a atividade informada pelo termostato durante a preparação.

<a id="equipment-shutdown"></a>

### Desligamento do equipamento

O [Desligamento do equipamento](room-assist.pt-br.md#equipment-shutdown) opcional do Room Assist pode manter um equipamento desligado preservando a temperatura-alvo e a histerese atuais do cômodo. O Controle do fornecimento segue a mesma demanda térmica; não aplica sua própria histerese à temperatura solicitada corrigida nem trata uma partida protegida pendente como uma nova temperatura-alvo do cômodo.

Quando surge demanda, o **Atraso para ligar** do Fornecimento começa imediatamente, inclusive enquanto o equipamento espera o **Tempo mínimo desligado**. Essas esperas ocorrem junto com a proteção mínima de desligamento restante do próprio fornecimento. A fonte só pode partir enquanto a demanda continuar válida e pelo menos um terminal associado tiver modo ligado compatível e temperatura-alvo disponíveis e aceitos. O equipamento não espera que a fonte ligue para aceitar seu próprio pedido de partida.

Por exemplo, se restarem `60` segundos de proteção do equipamento e o Fornecimento exigir `20` segundos de demanda contínua, ambas as contagens começam com a demanda. A fonte pode partir após `60` segundos, sujeita à entrega dos comandos e à própria proteção; não se somam então outros `20` segundos. A demanda contínua de outro cômodo não reinicia esse relógio compartilhado de confirmação.

Quando termina a demanda térmica agregada, o **Atraso para desligar** começa enquanto ainda está terminando o **Tempo mínimo ligado** de algum equipamento. Uma fonte já ligada é mantida até o último horário permitido, sem iniciar um novo atraso completo após a retenção do equipamento. Uma retenção mínima ligada, sozinha, não pode iniciar uma fonte desligada. Outros cômodos ainda podem solicitar a fonte; um terminal indisponível ou comando Desligado malsucedido não mantém a demanda indefinidamente.

As saídas protegem equipamentos diferentes. Seus intervalos mínimos desligados começam nas próprias transições de modo ou interruptor; portanto as esperas coordenadas nem sempre são um único máximo universal. O controle automático não encurta uma proteção válida de uma saída física porque outra terminou de esperar.

Se o sensor do cômodo ficar indisponível, o Room Assist restaura o modo e a
temperatura-alvo programados quando a proteção de partida permitir. O
fornecimento volta à fonte de demanda configurada somente depois que a
restauração é aceita. Se as leituras dessa fonte estiverem indisponíveis ou
inválidas, a demanda fica desconhecida. Qualquer suspensão manual do
fornecimento continua em vigor durante o processo.

Use o interruptor para uma **fonte compartilhada distinta**, como um relé de solicitação da caldeira. Um interruptor que desliga indiretamente o mesmo equipamento gerenciado cria dois caminhos de comando para um dispositivo e não é aceito como segundo atuador de desligamento. O Velair não pode deduzir relações físicas arbitrárias entre interruptor e equipamento. O gráfico do Room Assist separa pedidos dos equipamentos e estados das fontes associadas; comando aceito ou estado ligado informado não comprova fluxo de calor, abertura de válvula ou operação física do compressor.

<a id="timing-and-manual-control"></a>
## Temporização e controle manual

**Atraso para ligar** exige demanda contínua antes de iniciar o fornecimento. Se a demanda desaparece ou fica desconhecida, a contagem reinicia. Ela pertence ao fornecimento: um cômodo pode parar de solicitar enquanto outro continua, sem reiniciar a espera. **Tempo mínimo desligado** adia o reinício após desligar. Quando surge demanda, vale a maior espera: o **tempo mínimo desligado restante** ou o **atraso para ligar completo**. Eles não são somados.

Por exemplo, com tempo mínimo desligado de 60 segundos e atraso para ligar de 20 segundos:

- Desligado há um dia: a proteção terminou; espere somente 20 segundos desde o surgimento da demanda.
- Demanda logo após desligar: espere 60 segundos, o maior dos tempos configurados.
- Demanda 50 segundos após desligar: restam 10 segundos de proteção. Espere 20 segundos desde a demanda, permitindo ligar 70 segundos após o desligamento.

A demanda deve continuar durante toda a espera. Estado ao vivo mostra o tempo restante e se a confirmação de demanda ou o tempo mínimo desligado impede o início. Zero desativa apenas a espera correspondente; a outra continua valendo.

**Atraso para desligar** exige um período contínuo sem demanda antes de desligar; a volta da demanda cancela o atraso. As três configurações aceitam segundos inteiros de 0 a 86.400 e têm padrão zero. Não existe tempo mínimo ligado forçado que mantenha a fonte ativa depois de as válvulas poderem ter fechado.

Mudar o nome ou uma distância de parada atualmente sem uso não reinicia o ciclo
de demanda nem o atraso. Reativar um fornecimento usa a última transição comunicada
para desligado para respeitar o tempo mínimo desligado.

Desligar fora do Velair o interruptor de um fornecimento habilitado suspende o controle automático. Uma notificação persistente do Home Assistant e uma entrada em Atividade explicam que o fornecimento foi desligado fora do Velair e permanece pausado até a retomada. O motivo também aparece junto a **Retomar automático** e no Estado ao vivo. Temperaturas disponíveis continuam visíveis durante a pausa. Use **Retomar automático** para reavaliar a demanda atual; retomar não implica ligar. Um novo atraso para ligar começa quando a demanda é confirmada, e o tempo mínimo desligado continua valendo. A suspensão é salva entre reinícios. Salvar outras alterações não a remove. Desabilitar ou excluir o fornecimento não chama o interruptor.

Um desligar manual mais recente tem prioridade sobre um pedido de salvar ou
retomar em curso. Retome explicitamente de novo se você quiser controle automático
após esse desligar. A suspensão mantém-se também após migração de unidades e reinício.

Um interruptor indisponível ou comando falhado é indicado no fornecimento.
As tentativas de entrega são limitadas e não se repetem a cada atualização do
sensor. A aceitação de um comando pelo Home Assistant não prova que o equipamento
físico tenha funcionado.

Fornecimentos importados ficam desativados e suspensos. Revise a saída, os
cômodos e as fontes de demanda. Ative o fornecimento, salve e retome
explicitamente o controle automático quando for apropriado. Cópias de
segurança com fontes de demanda configuradas requerem, no mínimo, o modelo portátil 34.
O alinhamento do incremento de temperatura **Zero** requer o modelo 35 e a opção de retorno **Restaurar configuração anterior** requer o modelo 36.
As [seções exportadas](usage.pt-br.md#portability) determinam o modelo que o Velair usa.

<a id="supply-correction-notices"></a>
## Avisos de correção do fornecimento

Quando o controle automático está ativo, o Home Assistant informa que o interruptor está ligado e não há demanda, o Velair solicita o desligamento após aplicar o atraso configurado. Se o estado ligado informado não tiver um comando correspondente do Velair e o Home Assistant informar uma transição para desligado associada à solicitação, o Velair publica um aviso de correção individual. A correção só conta se o contexto do Home Assistant vincular o estado desligado informado à solicitação e for possível determinar que não há demanda.

Três correções para o mesmo fornecimento e interruptor em dez minutos geram um aviso de correções repetidas. Correções individuais, correções repetidas e pausas têm notificações próprias e limites independentes de uma notificação a cada 15 minutos por fornecimento e interruptor. Atribuir outro interruptor reinicia a contagem de correções repetidas. O Velair publica uma notificação persistente no Home Assistant. Se a integração Atividade estiver disponível, o Velair também adiciona uma entrada do interruptor em **Atividade**.

Abra o evento de acionamento do interruptor em **Atividade** para ver se o Home Assistant mostra a ação ou automação que o causou. Se houver apenas uma mudança de estado, procure um comando ou uma atualização de estado nos registros da integração do dispositivo. Por exemplo, uma integração pode informar que o interruptor está desligado assim que recebe a solicitação e depois informar que está ligado, enquanto o relé físico permaneceu ligado o tempo todo. Os avisos descrevem os estados informados e as solicitações de desligamento do Velair. Consulte a resposta do dispositivo para verificar se o relé realmente comutou.

<a id="preconditioning-master-and-performance"></a>
## Mestre do pré-condicionamento e desempenho

O [Mestre do pré-condicionamento](adaptive-preconditioning.pt-br.md#preconditioning-master)
limita o início da preparação dos cômodos dependentes. O fornecimento compartilhado
segue a demanda dos cômodos. Uma instalação com caldeira controlada por válvulas
não precisa automaticamente de um mestre; o Velair não cria dependências entre
estas configurações.

O controlador escuta as entidades configuradas e usa um único processo de trabalho
que agrupa eventos e, no máximo, um temporizador por fornecimento. Não faz consulta periódica,
não salva amostras de temperatura e não exige um navegador aberto. Alterações
rotineiras de temperatura sem uma mudança relevante do estado de controle não
transmitem novamente o estado completo do painel.
