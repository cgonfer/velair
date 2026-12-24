<a id="shared-climate-supply"></a>
# Fornecimento de climatização partilhado
<!-- velair-docs:start -->
Traduções: [Original em inglês](shared-climate-supply.md) · [Español](shared-climate-supply.es.md) · [Français](shared-climate-supply.fr.md) · [Deutsch](shared-climate-supply.de.md) · [Italiano](shared-climate-supply.it.md) · [Nederlands](shared-climate-supply.nl.md) · [Polski](shared-climate-supply.pl.md) · [Português (Brasil)](shared-climate-supply.pt-br.md) · [Português (Portugal)](shared-climate-supply.pt-pt.md) · [Русский](shared-climate-supply.ru.md) · [Estado das traduções](../translation-status.md)

<details>
<summary>Estado desta tradução</summary>

| Informação | Estado |
| --- | --- |
| Versão de referência | 1.9.3-beta.19 |
| Última sincronização | 2026-12-24 |
| Revisão linguística | Tradução assistida por IA |
| Em relação ao original | Sincronizada com o original em inglês. |

</details>

---
<!-- velair-docs:end -->

O fornecimento de climatização partilhado controla um `switch` comum, como
um relé de pedido à caldeira, de acordo com a procura dos termóstatos associados.
O Velair pode estimar a procura pelas temperaturas das divisões ou usar a
atividade comunicada pelos termóstatos. Ative o fornecimento em **Controlo do
fornecimento** quando a configuração estiver pronta.

<a id="configure-a-supply"></a>
## Configurar um fornecimento

Abre **Controlo do fornecimento** no painel do Velair e escolhe **Adicionar
fornecimento**. Seleciona um elemento da lista para editar os detalhes ao lado,
ou por baixo num ecrã estreito. Sem fornecimentos, o convite inicial oferece a
mesma ação. A lista **Fornecimentos partilhados** representa circuitos de
aquecimento ou arrefecimento controlados, separados de agrupamentos gerais de
termóstatos.

Use **Subir** e **Mover para baixo** junto dos fornecimentos guardados para ordenar a lista. O seletor de fornecimento no editor do cartão usa a mesma ordem. Mover um fornecimento guarda a posição independentemente das alterações pendentes e preserva a configuração guardada do controlo automático. Consulte [Ordem das bibliotecas](usage.pt-pt.md#library-order).

Define o **Nome do fornecimento**, escolhe um interruptor existente e a
**Finalidade do fornecimento** (Aquecimento ou Arrefecimento), e seleciona os
termóstatos geridos alimentados por esse circuito. Cada interruptor só pode
pertencer a um fornecimento. Os interruptores de controlo do próprio Velair não
podem ser usados como saídas.

A finalidade descreve o que o equipamento fornece. Não altera os modos HVAC dos
termóstatos: uma fonte de aquecimento só responde à procura de calor; uma fonte
de arrefecimento só responde à procura de frio.

Cada elemento da lista identifica a finalidade, o número de termóstatos, o
interruptor escolhido e o estado guardado do controlo automático. Edita nome,
interruptor e finalidade diretamente no resumo superior, junto do controlo de
ativação. Cada definição aparece uma única vez; não existe
uma secção separada de definições do fornecimento. **Estado do interruptor** é o
estado observado da entidade; o resumo da lista descreve a configuração guardada.
O interruptor de ativação só altera um rascunho até guardares: pode aparecer
ativado enquanto a lista ainda indica Desativado. A procura não é avaliada com
o controlo desativado ou suspenso. Os botões de informação explicam estas
diferenças, o controlo exclusivo, a finalidade e os tempos sem alongar o formulário.

Usa **Remover fornecimento**, o caixote do lixo na lista, para remover um elemento.
A remoção também só se aplica ao guardar. Expande **Opções de temporização**,
**Procura e histerese** ou **Termóstatos associados** para editar essa parte.
A ajuda ao lado do título da funcionalidade abre um resumo e este guia.
Mudar de fornecimento mantém as alterações por guardar. **Guardar fornecimentos**, na parte inferior do editor,
aplica toda a lista editada, incluindo remoções. A ação mantém-se visível durante
a edição de um rascunho quando o rodapé está fora do ecrã.
Continua disponível no estado vazio quando removes o último fornecimento.
Como em Modelos e Predefinições, não existe botão separado para descartar.
Ao sair do separador com alterações, é pedida confirmação para as descartar;
ao regressar, volta a lista guardada. A navegação aguarda um pedido de guardar
ou retomar em curso.

Repor todos os valores editados nos valores guardados elimina o rascunho, permitindo
novamente atualizações em direto e **Retomar controlo automático**. Alterações
guardadas chegam aos outros painéis ligados mesmo sem mudança da procura.

Defina a **Fonte da procura** do fornecimento em **Procura e histerese**.

- **Histerese** é a opção predefinida. O Velair compara a temperatura da divisão
  com a temperatura-alvo para estimar quando deve pedir ou parar o aquecimento
  ou o arrefecimento.
- **Atividade do termóstato** segue a atividade de aquecimento ou arrefecimento
  comunicada. Escolha esta opção só depois de confirmar que o termóstato comunica
  **A aquecer** ou **A arrefecer** com o fornecimento partilhado ainda desligado.

Por predefinição, cada termóstato tem a opção **Usar a fonte da procura do fornecimento** selecionada.
Em **Termóstatos associados**, pode escolher outra fonte. Se o termóstato só
comunicar a procura depois de o fornecimento arrancar, escolha **Usar histerese**
na linha desse termóstato.

Para os termóstatos que usam **Histerese**, escolha o modo e as diferenças de
temperatura do fornecimento. Cada termóstato herda o modo e pode usar valores
numéricos próprios. Na linha do termóstato, **Histerese do termóstato** oferece
**Usar histerese do fornecimento** e **Valores de histerese personalizados**.
As diferenças personalizadas e os limites efetivos aparecem por baixo da fonte
da procura do termóstato. No modo **Histerese personalizada**, os dois valores
podem ser herdados separadamente. São diferenças de temperatura na unidade
atual do painel. Se mudar de unidade, a conversão trata-as como diferenças de
temperatura. Passar um termóstato para **Atividade do termóstato** mantém os
valores de histerese guardados para utilização posterior.

Os campos numéricos assinalam valores inválidos durante a edição. A histerese tem
de ser finita e não negativa; uma exceção vazia herda o valor do fornecimento.
Não é possível guardar enquanto algum fornecimento tiver números inválidos;
a lista assinala o elemento a corrigir.

Guarda explicitamente para aplicar. Ativar o fornecimento dá ao Velair controlo
automático exclusivo do interruptor. Evita outras automatizações a controlar
continuamente a mesma saída.

Falhas ao guardar aparecem junto à ação de guardar.
Erros de configuração identificam o fornecimento, o campo e a correção; o Velair
seleciona esse fornecimento, abre a secção e assinala e foca o campo. Erros do Home
Assistant ou de ligação mantêm a explicação original, sem os atribuir a outro campo.
Os rascunhos ficam disponíveis para corrigir e tentar novamente, mesmo depois
de remover o último fornecimento.

<a id="live-status"></a>
## Estado em tempo real

Escolha **Estado em tempo real** no cabeçalho de um fornecimento guardado para abrir o monitor somente leitura. Ele usa a configuração guardada, mesmo com alterações não guardadas no editor. Fornecimentos novos precisam ser guardados antes de abrir o monitor.

O resumo mostra o estado do interruptor comunicado pelo Home Assistant, o número de termóstatos a pedir fornecimento e o estado do controlo automático, incluindo esperas de tempo mínimo desligado ou atraso para desligar. A confirmação de aquecimento, arrefecimento, abertura da válvula ou circulação de água requer dados do equipamento.

Quando o Velair calcula a procura pela temperatura e há leituras, a linha de temperatura do termóstato mostra a leitura atual, a temperatura-alvo efetiva e os limites de início e paragem. Uma faixa hachurada com a cor de tema do Room Assist marca o intervalo entre os limites, haja ou não um pedido. Com procura, uma seta fina colorida vai da leitura atual ao limite de paragem: laranja para aquecimento, azul para arrefecimento. Indica a direção de temperatura solicitada, não fluxo térmico nem operação física confirmada. Sem procura, a seta desaparece e o marcador atual é neutro; a faixa estática continua visível. A temperatura aumenta da esquerda para a direita nos dois sentidos. Valores e rótulos ficam visíveis sem passar o cursor, mesmo em ecrãs móveis. A leitura atual e o alvo aparecem centrados nas suas posições reais; rótulos próximos usam linhas separadas. Cada marcador agrupa a temperatura-limite e a distância com sinal ao alvo, sem tabela separada.

Os rótulos destacam o próximo limite relevante. Durante a procura, **Para a** identifica o limite de paragem. Antes de a leitura ultrapassar o início, esse limite é simplesmente **Limite inferior** no aquecimento ou **Limite superior** no arrefecimento. Depois de entrar na faixa de retenção, **Reinicia a** identifica o limite do próximo ciclo. Sem procura, **Inicia a** fica destacado e o outro limite usa nome neutro. Limites coincidentes partilham um marcador. Se a procura for desconhecida, o marcador fica neutro.

Para termóstatos que usam **Atividade do termóstato**, a linha de temperatura
mostra a leitura atual e a temperatura-alvo ou o intervalo comunicado, quando
disponíveis. As ondas laranja indicam um pedido de aquecimento e as ondas azuis
indicam um pedido de arrefecimento. Com o monitor aberto, as ondas pulsam uma
vez quando chega um novo pedido e ficam estáticas até o pedido terminar. Com a
preferência por movimento reduzido, ficam sempre estáticas. O resumo mostra
separadamente o estado observado do interruptor e as esperas aplicáveis. A
atividade não comunicada aparece como desconhecida.

Quando o Room Assist controla a procura, o monitor identifica essa origem e usa o seu sensor e limites de controlo efetivos, em vez de tratar o alvo corrigido do termóstato como alvo da divisão. A pergunta de ajuda **Porque não é utilizada a minha histerese de fornecimento?** ou **Porque é que o Room Assist é a fonte da procura?** explica a prioridade do Room Assist e os ajustes guardados de fornecimento inativos. Só abre ao selecionar e mantém essa escolha durante atualizações. Instruções normais de início/paragem não se repetem abaixo do gráfico; dados indisponíveis ou não avaliados continuam explicados. Por exemplo, alvo de conforto de 17 °C com limites de 16 e 18 °C significa início 1 °C abaixo e paragem 1 °C acima, mesmo se a distância de início do fornecimento, não usada, for 0,2 °C. Intervalos nativos do Room Assist podem usar um só limite: marcadores coincidentes não significam distância zero ao alvo de conforto. Leituras ausentes e procura não avaliada são explícitas, sem manter um pedido anterior como dado atual. Termóstatos desligados e fornecimentos desativados ou suspensos mantêm leituras atuais disponíveis, sem apresentar alvos ou limites não avaliados.

O monitor recebe atualizações enquanto aberto e encerra a inscrição ao fechar. Mostra as últimas leituras informadas ao Home Assistant; não aumenta a frequência de informes dos dispositivos, não simula temperaturas e não armazena histórico.

<a id="how-estimated-demand-works"></a>
## Como funciona a procura estimada

Novos fornecimentos no painel usam **Parar no alvo**, com **Histerese de ativação** de **0.3 °C** ou **0.54 °F** e **Histerese de desativação** zero. São diferenças de temperatura equivalentes; os termostatos herdam os valores do fornecimento até escolher valores próprios. Os exemplos abaixo usam valores diferentes para esclarecer cada modo.

Quando se usa **Histerese** como fonte da procura, esta define um limite de início e outro de paragem.
Entre eles, a procura anterior mantém-se. Todas as comparações incluem o próprio
limite. Exemplos com alvo de 22 °C:

Os valores de histerese são diferenças de temperatura em relação ao alvo. A histerese de ativação determina o início da procura. A de desativação define quanto a temperatura deve ultrapassar o alvo, no sentido do aquecimento ou arrefecimento, para terminar a procura. Parar no alvo usa zero para a desativação. Simétrica aplica o mesmo valor dos dois lados; Histerese personalizada permite ajustar ambos separadamente.

| Modo | Valores | Aquecimento: início / paragem | Arrefecimento: início / paragem |
| --- | --- | --- | --- |
| Parar no alvo (predefinido) | Histerese de ativação 0,5 °C | ≤21,5 / ≥22 °C | ≥22,5 / ≤22 °C |
| Simétrica | Histerese simétrica 0,5 °C de cada lado | ≤21,5 / ≥22,5 °C | ≥22,5 / ≤21,5 °C |
| Histerese personalizada | Histerese de ativação 0,5 °C; Histerese de desativação 0,2 °C | ≤21,5 / ≥22,2 °C | ≥22,5 / ≤21,8 °C |

O gráfico em **Procura e histerese** acompanha a edição da finalidade, modo e
distâncias. Usa um alvo de exemplo identificado, não o alvo real de um termóstato.
As temperaturas aparecem junto dos marcadores de início e fim; os segmentos ligam
cada distância de histerese ao alvo. O eixo identificado da temperatura da divisão
cresce para a direita. A nota explica que, entre início e paragem, uma procura
existente continua; sem procura anterior, não começa outra. O aquecimento solicita
fornecimento do lado frio e o arrefecimento do lado quente. O gráfico explica a
estimativa, sem simular equipamento ou atrasos. O alvo de exemplo é 22 °C ou 72 °F.
Durante valores vazios, incompletos ou inválidos, um gráfico cinzento sem leituras
mantém a altura da pré-visualização até o valor voltar a ser válido.

**Histerese de ativação** é a diferença de temperatura em relação ao alvo antes de solicitar aquecimento ou arrefecimento. **Histerese de desativação** é a diferença além do alvo antes de terminar a solicitação. **Histerese simétrica** aplica a mesma diferença de cada lado do alvo, não a largura total da faixa. **Histerese personalizada** permite definir ativação e desativação separadamente. Ambas aceitam zero; com ambas zero, exatamente no alvo significa sem demanda. Dentro da faixa após reiniciar, mudar o alvo ou a histerese, não se presume nova demanda. Trocar de modo preserva os valores personalizados de parada, que voltam a valer ao retornar à **Histerese personalizada**.

**Parar no alvo** é o ponto de partida recomendado para termóstatos comuns.
Simétrica e Personalizada são opções avançadas: o termóstato pode fechar a válvula
ou parar o compressor no alvo, antes de atingir o limite de paragem além do alvo.
A fonte partilhada pode continuar solicitada. Estas definições estimam a procura;
não alteram os limites próprios do termóstato nem forçam a circulação de calor.

Mantém separados os limites de fornecimentos de aquecimento e arrefecimento que
partilhem um termóstato de intervalo. Grandes distâncias de paragem podem conservar
procura de calor quando começa o arrefecimento, ou o contrário. Os fornecimentos
agregam de forma independente e não têm interbloqueio entre saídas opostas.
Usa interbloqueios adequados no equipamento quando necessário.

A fonte é solicitada se pelo menos um termóstato associado tiver procura válida.
Um termóstato desligado ou com direção HVAC incompatível não a solicita, exceto por um pedido válido pendente de [Desligamento do equipamento](#equipment-shutdown) controlado pelo Room Assist. Dados
indisponíveis ou em falta produzem procura desconhecida; não conservam um pedido
anterior indefinidamente. Outras divisões válidas continuam a poder solicitar.
Sem nenhuma divisão válida a solicitar, o fornecimento pede para desligar após
o atraso configurado.

São usados os alvos atuais dos termostatos, incluindo alterações manuais e alvos aplicados pelo Pré-condicionamento adaptativo ou Regresso planeado. Pausar uma programação não desativa o controlo automático do fornecimento. Uma faixa válida usa o limite inferior para aquecimento e o superior para arrefecimento por predefinição. Para uma faixa fixa de Aquecimento ou Arrefecimento com **Alvo de referência** selecionado em **Definições → Dispositivos de climatização e grupos**, o controlo do fornecimento usa o mesmo limite e a direção do modo fixo. Um alvo ambíguo não pode solicitar fornecimento.

<a id="how-thermostat-activity-works"></a>
## Como funciona a atividade do termóstato

No Home Assistant, abra **Ferramentas de programador → Estados** e localize a
entidade `climate` do termóstato. Antes de escolher **Atividade do termóstato**,
verifique se o atributo `hvac_action` muda para `heating` ou `cooling`, conforme
a finalidade, enquanto o fornecimento partilhado ainda está desligado. Se o
termóstato só comunica a atividade depois de o fornecimento arrancar, escolha
uma fonte de procura diferente para o iniciar.

Um termóstato disponível, num modo HVAC compatível, pede fornecimento quando
a atividade corresponde à finalidade do fornecimento. Em repouso, o termóstato
não faz pedidos. Quando a atividade não é comunicada ou não é reconhecida, a
procura é desconhecida e não dá origem a um pedido. O Velair mantém a fonte
selecionada. Para usar a temperatura, selecione **Usar histerese** na linha desse
termóstato. Os restantes termóstatos podem continuar a pedir fornecimento quando
a respetiva procura é válida.

Quando um grupo de divisão usa **Atividade do termóstato**, o Velair verifica o
termóstato do grupo designado para receber comandos ou todos os que recebem
comandos, consoante o modo de envio. Qualquer membro com atividade compatível
pode pedir fornecimento. Se nenhum o pedir e a atividade de um deles for
desconhecida, a procura do grupo é desconhecida.

<a id="room-assist"></a>
## Room Assist

Um painel informativo azul no início de **Procura e histerese**, antes do seletor
de modo, explica a prioridade do Room Assist e quando se aplica a histerese.

Quando o Room Assist controla o alvo ativo de uma divisão, o fornecimento partilhado segue a procura efetiva confirmada pelo Room Assist, qualquer que seja a fonte configurada. Na regulação normal, a fase `towards_upper` no aquecimento fixo pede calor e `towards_lower` no arrefecimento fixo pede arrefecimento. O controlo de intervalos nativos segue a direção confirmada. Os limites de comutação do Room Assist têm prioridade; a histerese do fornecimento e as exceções por divisão não são aplicadas novamente.

Durante a preparação antecipada com deslocamento positivo configurado, o Room Assist inclui também o pedido temporário de aquecimento ou arrefecimento da preparação na procura efetiva. A fase habitual de histerese é mantida separadamente. Por exemplo, um objetivo de aquecimento de `21 °C` com margem de preparação de `0.1 °C` pode pedir calor até `20.9 °C`, mesmo que a fase habitual estivesse em repouso. O arrefecimento para `24 °C` faz o equivalente em `24.1 °C`. O alvo temporário do dispositivo não é um novo objetivo da divisão. Quando o extra termina, o Room Assist retoma a procura habitual, que pode terminar ou manter o pedido. O fornecimento mantém os atrasos, tempos mínimos e agregação entre divisões existentes, sem uma regra separada de preparação.

Só são utilizadas intenções de controlo atuais e confirmadas. Um alvo assistido inválido ou pendente significa procura desconhecida até haver confirmação válida. Terminar a preparação também invalida o seu antigo pedido temporário se a reposição do alvo normal falhar.

O alvo corrigido do termóstato não é comparado com um sensor externo da divisão. O Room Assist pode deixar de pedir fornecimento mesmo que o termóstato continue a comunicar o mesmo alvo ajustado.

Sem Room Assist, o fornecimento usa a fonte da procura configurada. Com
**Histerese**, o desvio de pré-condicionamento pode alterar a temperatura-alvo
do termóstato usada para estimar a procura. Com **Atividade do termóstato**, o
pedido segue a atividade comunicada pelo termóstato durante a preparação.

<a id="equipment-shutdown"></a>

### Desligamento do equipamento

O [Desligamento do equipamento](room-assist.pt-pt.md#equipment-shutdown) opcional do Room Assist pode manter um equipamento desligado preservando a temperatura-alvo e a histerese atuais da divisão. O Controlo do fornecimento segue a mesma procura térmica; não aplica sua própria histerese à temperatura solicitada corrigida nem trata um arranque protegido pendente como uma nova temperatura-alvo da divisão.

Quando surge procura, o **Atraso para ligar** do Fornecimento começa imediatamente, inclusive enquanto o equipamento espera o **Tempo mínimo desligado**. Essas esperas ocorrem junto com a proteção mínima de desligamento restante do próprio fornecimento. A fonte só pode arrancar enquanto a procura continuar válida e pelo menos um terminal associado tiver modo ligado compatível e temperatura-alvo disponíveis e aceites. O equipamento não espera que a fonte ligue para aceitar o seu próprio pedido de arranque.

Por exemplo, se restarem `60` segundos de proteção do equipamento e o Fornecimento exigir `20` segundos de procura contínua, ambas as contagens começam com a procura. A fonte pode arrancar após `60` segundos, sujeita à entrega dos comandos e à própria proteção; não se somam então outros `20` segundos. A procura contínua de outra divisão não reinicia esse relógio partilhado de confirmação.

Quando termina a procura térmica agregada, o **Atraso para desligar** começa enquanto ainda está terminando o **Tempo mínimo ligado** de algum equipamento. Uma fonte já ligada é mantida até o último horário permitido, sem iniciar um novo atraso completo após a retenção do equipamento. Uma retenção mínima ligada, sozinha, não pode iniciar uma fonte desligada. Outras divisões ainda podem solicitar a fonte; um terminal indisponível ou comando Desligado malsucedido não mantém a procura indefinidamente.

As saídas protegem equipamentos diferentes. Seus intervalos mínimos desligados começam nas próprias transições de modo ou interruptor; portanto as esperas coordenadas nem sempre são um único máximo universal. O controlo automático não encurta uma proteção válida de uma saída física porque outra terminou de esperar.

Se o sensor da divisão ficar indisponível, o Room Assist repõe o modo e a
temperatura-alvo programados quando a proteção de arranque o permitir. O
fornecimento só regressa à fonte da procura configurada após a aceitação da
reposição. Se as leituras dessa fonte estiverem indisponíveis ou inválidas, a
procura é desconhecida. Uma suspensão manual do fornecimento mantém-se em vigor
durante todo o processo.

Use o interruptor para uma **fonte partilhada distinta**, como um relé de solicitação da caldeira. Um interruptor que desliga indiretamente o mesmo equipamento gerido cria dois caminhos de comando para um dispositivo e não é aceite como segundo atuador de desligamento. O Velair não pode deduzir relações físicas arbitrárias entre interruptor e equipamento. O gráfico do Room Assist separa pedidos dos equipamentos e estados das fontes associadas; comando aceite ou estado ligado informado não comprova fluxo de calor, abertura de válvula ou operação física do compressor.

<a id="timing-and-manual-control"></a>
## Temporização e controlo manual

**Atraso para ligar** exige procura contínua antes de iniciar o fornecimento. Se a procura desaparece ou fica desconhecida, a contagem reinicia. Ela pertence ao fornecimento: uma divisão pode parar de solicitar enquanto outro continua, sem reiniciar a espera. **Tempo mínimo desligado** adia o reinício após desligar. Quando surge procura, vale a maior espera: o **tempo mínimo desligado restante** ou o **atraso para ligar completo**. Eles não são somados.

Por exemplo, com tempo mínimo desligado de 60 segundos e atraso para ligar de 20 segundos:

- Desligado há um dia: a proteção terminou; espere somente 20 segundos desde o surgimento da demanda.
- Demanda logo após desligar: espere 60 segundos, o maior dos tempos configurados.
- Demanda 50 segundos após desligar: restam 10 segundos de proteção. Espere 20 segundos desde a demanda, permitindo ligar 70 segundos após o desligamento.

A demanda deve continuar durante toda a espera. Estado em tempo real mostra o tempo restante e se a confirmação de demanda ou o tempo mínimo desligado impede o início. Zero desativa apenas a espera correspondente; a outra continua valendo.

**Atraso para desligar** exige um período contínuo sem demanda antes de desligar; a volta da demanda cancela o atraso. As três configurações aceitam segundos inteiros de 0 a 86.400 e têm predefinição zero. Não existe tempo mínimo ligado forçado que mantenha a fonte ativa depois de as válvulas poderem ter fechado.

Mudar o nome ou uma distância de paragem atualmente sem uso não reinicia o ciclo
de procura nem o atraso. Reativar um fornecimento usa a última transição comunicada
para desligado para respeitar o tempo mínimo desligado.

Desligar fora do Velair o interruptor de um fornecimento ativado suspende o controlo automático. Uma notificação persistente do Home Assistant e uma entrada em Atividade explicam que o fornecimento foi desligado fora do Velair e permanece pausado até a retomada. O motivo também aparece junto a **Retomar automático** e no Estado em tempo real. Temperaturas disponíveis continuam visíveis durante a pausa. Use **Retomar automático** para reavaliar a demanda atual; retomar não implica ligar. Um novo atraso para ligar começa quando a demanda é confirmada, e o tempo mínimo desligado continua valendo. A suspensão é guardada entre reinícios. Guardar outras alterações não a remove. Desabilitar ou excluir o fornecimento não chama o interruptor.

Um desligar manual mais recente tem prioridade sobre um pedido de guardar ou
retomar em curso. Retoma explicitamente de novo se pretenderes controlo automático
após esse desligar. A suspensão mantém-se também após migração de unidades e reinício.

Um interruptor indisponível ou comando falhado é indicado no fornecimento.
As tentativas de entrega são limitadas e não se repetem a cada atualização do
sensor. A aceitação de um comando pelo Home Assistant não prova que o equipamento
físico tenha funcionado.

Fornecimentos importados ficam desativados e suspensos. Reveja a saída, as
divisões e as fontes da procura. Ative o fornecimento, guarde e retome
explicitamente o controlo automático quando for adequado. As cópias de
segurança com fontes da procura configuradas requerem, no mínimo, o modelo portátil 34.
O alinhamento do incremento de temperatura **Zero** requer o modelo 35 e a opção de regresso **Restaurar configuração anterior** requer o modelo 36.
As [secções exportadas](usage.pt-pt.md#portability) determinam o modelo que o Velair utiliza.

<a id="supply-correction-notices"></a>
## Avisos de correção do fornecimento

Quando o controlo automático está ativo, o Home Assistant indica que o interruptor está ligado e não há procura, o Velair pede o desligamento após aplicar o atraso configurado. Se o estado ligado comunicado não tiver um comando correspondente do Velair e o Home Assistant comunicar uma transição para desligado associada ao pedido, o Velair apresenta um aviso de correção individual. A correção só conta se o contexto do Home Assistant ligar o estado desligado comunicado ao pedido e for possível determinar que não há procura.

Três correções para o mesmo fornecimento e interruptor em dez minutos geram um aviso de correções repetidas. Correções individuais, correções repetidas e pausas têm notificações próprias e limites independentes de uma notificação a cada 15 minutos por fornecimento e interruptor. Atribuir outro interruptor reinicia a contagem de correções repetidas. O Velair publica uma notificação persistente no Home Assistant. Se a integração Atividade estiver disponível, o Velair também adiciona uma entrada do interruptor em **Atividade**.

Abre o evento de ligação do interruptor em **Atividade** para veres se o Home Assistant indica a ação ou automatização que o provocou. Se só houver uma alteração de estado, procura um comando ou uma atualização de estado nos registos da integração do dispositivo. Por exemplo, uma integração pode comunicar que o interruptor está desligado assim que recebe o pedido e depois indicar que está ligado, apesar de o relé físico ter permanecido ligado. Os avisos descrevem os estados comunicados e os pedidos de desligamento do Velair. Consulta a resposta do dispositivo para verificar se o relé comutou.

<a id="preconditioning-master-and-performance"></a>
## Mestre do pré-condicionamento e desempenho

O [Mestre do pré-condicionamento](adaptive-preconditioning.pt-pt.md#preconditioning-master)
limita o início da preparação das divisões dependentes. O fornecimento partilhado
segue a procura das divisões. Uma instalação com caldeira controlada por válvulas
não precisa automaticamente de um mestre; o Velair não cria dependências entre
estas definições.

O controlador escuta as entidades configuradas e usa um único processo de trabalho
que agrupa eventos e, no máximo, um temporizador por fornecimento. Não faz sondagem,
não guarda amostras de temperatura e não exige um navegador aberto. Alterações
rotineiras de temperatura sem uma mudança relevante do estado de controlo não
transmitem novamente o estado completo do painel.
