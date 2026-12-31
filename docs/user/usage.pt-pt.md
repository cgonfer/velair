<a id="usage-guide"></a>
# Guia de utilização
<!-- velair-docs:start -->
Traduções: [Original em inglês](usage.md) · [Español](usage.es.md) · [Français](usage.fr.md) · [Deutsch](usage.de.md) · [Italiano](usage.it.md) · [Nederlands](usage.nl.md) · [Polski](usage.pl.md) · [Português (Brasil)](usage.pt-br.md) · [Português (Portugal)](usage.pt-pt.md) · [Русский](usage.ru.md) · [Estado das traduções](../translation-status.md)

<details>
<summary>Estado desta tradução</summary>

| Informação | Estado |
| --- | --- |
| Versão de referência | 1.9.3-beta.23 |
| Última sincronização | 2026-12-31 |
| Revisão linguística | Tradução assistida por IA |
| Em relação ao original | Sincronizada com o original em inglês. |

</details>

---
<!-- velair-docs:end -->

Este guia explica o Velair do ponto de vista de quem usa o Home Assistant.

Use [Grupos de divisão](room-groups.pt-pt.md) quando vários dispositivos controlam o mesma divisão. O grupo tem uma programação, atribuição de Perfil e modelo de aprendizagem; a Visão geral continua mostrando os dispositivos individuais. Configure os membros no separador Grupos de divisão e a ordem de exibição em Definições.

Se várias unidades interiores partilharem uma unidade exterior que não possa aquecer e arrefecer em simultâneo, abra **Definições → Compatibilidade HVAC**. Escolha **Adicionar grupo de compatibilidade**, dê um nome único ao grupo e selecione pelo menos dois equipamentos de climatização geridos. Cada equipamento só pode pertencer a um grupo de compatibilidade, mesmo com a monitorização desativada. Os membros de um grupo de divisão podem utilizar unidades exteriores diferentes. A monitorização mantém as programações, os ajustes manuais e os comandos dos equipamentos inalterados.

As opções **Ativar monitorização** e **Notificações persistentes** estão ativas por predefinição em cada novo grupo. Desative as notificações para utilizar as suas próprias automações com o [sensor de conflito de modos HVAC](sensors.pt-pt.md#hvac-mode-conflict). O Velair pode indicar os modos que o Home Assistant deteta, mas não consegue evitar um bloqueio do equipamento.

O cabeçalho de **Compatibilidade HVAC** indica **Conflito** se algum grupo monitorizado tiver modos opostos. Caso contrário, indica **Indisponível** se faltar um sensor ou este estiver indisponível, **Desconhecido** se as leituras estiverem incompletas ou **OK** se nenhum grupo monitorizado apresentar conflitos. Os grupos desativados são ignorados. Sem grupos ativos, o cabeçalho não apresenta qualquer estado.

Expanda a secção para ver o estado de cada grupo. Selecione uma linha para editar o grupo ou utilize o ícone do caixote do lixo para remover o grupo e o respetivo sensor após confirmação. As notificações anteriores mantêm-se no Home Assistant.

<a id="outdoor-sensors"></a>
## Sensores exteriores

Se várias divisões utilizarem a mesma estação meteorológica, escolha o sensor de temperatura, o de humidade ou ambos em **Definições → Sensores exteriores**. Ao guardar, as seleções existentes mantêm-se inalteradas, mesmo quando apontam para a mesma entidade.

Escolha **Utilizar sensor global** para cada leitura exterior pretendida em [Conforto](comfort.pt-pt.md#indoor-vs-outdoor) ou para a temperatura exterior em [Pré-condicionamento](adaptive-preconditioning.pt-pt.md#outdoor-temperature-sensor). Alterar o sensor global só afeta essas seleções. Se remover a fonte global, a leitura ficará indisponível até escolher outra fonte. Para abrir uma exceção, escolha um sensor específico nessa funcionalidade. O cartão do termóstato mantém a sua própria seleção para a temperatura exterior.

Para configurar várias divisões de uma só vez, escolha **Aplicar às zonas**. Alterne entre **Conforto** e **Pré-condicionamento** para selecionar as leituras de cada divisão. **Selecionar tudo** inclui todas as leituras disponíveis na lista atual, mesmo as que utilizam outro sensor local. Desmarque as que pretende manter locais. As leituras que já utilizam um sensor global permanecem associadas e não contam como alterações. Reveja o total e o número de substituições e escolha **Aplicar** para guardar as duas listas em conjunto.

Num grupo de divisão, o Conforto aplica-se a cada membro. Se apenas alguns membros utilizarem outros sensores locais, ao selecionar uma leitura surgirá uma opção separada para **Substituir**. **Selecionar tudo** também assinala essa opção. Desmarque-a para manter os sensores locais desses membros. O Pré-condicionamento aplica-se ao grupo e ignora zonas com controlo externo. Todas as opções de ativação mantêm o estado atual.

<a id="library-order"></a>
## Ordem das bibliotecas

Use **Subir** e **Mover para baixo** junto das entradas guardadas para ordenar Perfis, Modos personalizados, Modelos, Predefinições climáticas, Grupos de divisão e fornecimentos partilhados. As setas aparecem apenas quando há pelo menos duas entradas guardadas visíveis; novos rascunhos não contam nem recebem setas. Os controlos funcionam em telemóvel, tablet e computador. Cada movimento é guardado imediatamente, independentemente de alterações pendentes no editor. Descartar um rascunho preserva a ordem guardada.

Os seletores reutilizam a ordem da biblioteca correspondente, incluindo Configuração ativa, Perfis dentro dos Modos, modelos e predefinições da programação, destinos do Regresso planeado e fornecimentos no editor do cartão. As opções integradas mantêm as posições. Novos Perfis, Modos personalizados, Modelos, predefinições e fornecimentos são acrescentados ao fim; mudar o nome de uma entrada preserva a posição.

Os Grupos de divisão partilham a ordem de unidades definida em Definições. Mover um grupo na biblioteca altera a ordem relativa dos grupos nas outras vistas por unidade, mantendo os equipamentos independentes nas posições atuais. Um novo grupo ocupa inicialmente a posição do seu primeiro membro nessa ordem. A ordem dos membros dentro de um grupo continua a ser uma definição separada.

A ordem é guardada pelo Velair e partilhada entre navegadores. Inclua **Definições** ao exportar e importar uma cópia de segurança para transportar as preferências das bibliotecas. Importar apenas recursos mantém as preferências de ordem locais compatíveis.

<a id="climate-name-display"></a>

## Apresentação dos nomes dos equipamentos de climatização

Em **Definições** do painel da barra lateral, **Apresentação dos nomes dos equipamentos de climatização** permite escolher como os equipamentos geridos são identificados em todo o Velair. **Nomes atuais (predefinição)** mantém os nomes que o Velair já apresenta, incluindo combinações dos nomes do dispositivo e da entidade. As instalações existentes mantêm automaticamente este formato.

**Nomes atuais com contexto de área** mantém esses nomes e acrescenta separadamente a área efetiva do Home Assistant quando equipamentos geridos partilham um nome. **Nomes das entidades com contexto** utiliza o nome próprio da entidade, ou o nome do dispositivo se for a sua entidade principal, com contexto separado do Home Assistant para nomes repetidos. Para um dispositivo chamado `Test` e uma entidade chamada `Test 2`, o formato atual é `Test Test 2`; o formato de entidade é `Test 2`, com contexto de área ou dispositivo quando necessário. A área própria da entidade tem prioridade sobre a área do dispositivo.

Quando o contexto de área ou dispositivo não permite distinguir nomes repetidos, o ID da entidade continua disponível como referência. As opções das listas pendentes nativas apresentam o contexto na mesma linha. Os nomes personalizados dos cartões e os nomes dos Grupos de divisão mantêm a prioridade. O Velair guarda esta preferência e partilha-a entre navegadores e cartões; altera-a nas Definições do painel da barra lateral. Não altera os nomes das entidades do Home Assistant, os seus IDs, programações ou comandos de climatização. As versões anteriores do Home Assistant mantêm os nomes existentes quando os metadados estruturados dos nomes não estão disponíveis.

<a id="sensor-entity-ids"></a>
## IDs de entidade dos sensores

Os novos sensores do Velair utilizam o ID da entidade de climatização de origem e a finalidade do sensor como base para os IDs iniciais. O Home Assistant aplica as suas regras de nomenclatura e resolve conflitos com IDs já ocupados. Assim, equipamentos com o mesmo nome visível podem receber IDs de sensores que permitem distingui-los. Os nomes dos sensores continuam traduzidos como antes.

Os sensores existentes mantêm os IDs registados, incluindo IDs personalizados. Alterar **Apresentação dos nomes dos equipamentos de climatização**, importar Definições ou reiniciar não altera esses IDs.

Os administradores podem abrir **Definições → Manutenção → Rever IDs de entidade dos sensores** para rever os sensores existentes. A revisão mostra o equipamento de origem, o ID atual e o ID proposto, incluindo sensores sem sufixo numérico e sensores de diagnóstico desativados. Nada é selecionado automaticamente. Seleciona as alterações pretendidas e confirma a mudança dos IDs; também podes fechar a revisão sem fazer alterações. Atualizar a revisão limpa as seleções. Uma proposta alterada ou desatualizada tem de ser revista novamente antes de ser aplicada.

Alterar um ID de entidade pode exigir atualizações em automações, painéis, modelos e referências externas. Revê essas referências antes de confirmar; o Velair não garante que as irá reescrever. Esta operação não altera os nomes dos sensores, as identidades internas, as definições nem os comandos de climatização. Se uma operação em lote falhar, o Velair tenta restaurar os IDs anteriores e comunica as alterações que permanecerem.

<a id="panel-navigation-and-direct-links"></a>
## Navegação do painel e ligações diretas

**Visão geral** está sempre disponível como separador. Se os separadores não
couberem no ecrã, deslize ou desloque horizontalmente a barra de separadores.
O botão **Mais** permanece no cabeçalho do Velair e abre uma janela sobre a secção atual. Selecione um atalho para abrir a secção correspondente e fechar a janela. Em navegadores sem suporte a caixas de diálogo modais, **Mais** abre diretamente o editor de menu completo.

Selecione **Personalizar menu** na janela para abrir o catálogo completo de secções e escolher o que aparece na barra de separadores e em **Mais**. Para adicionar um atalho, selecione a grelha vazia ao lado de uma secção sem separador. A grelha preenchida indica que o atalho está incluído. Selecione-a novamente para remover o atalho. O alfinete oferece **Mostrar como separador** ou **Ocultar separador**. Um alfinete preenchido indica que a secção tem um separador. Na primeira visita ao editor num telemóvel, uma dica explica para que servem os alfinetes. Se o novo separador ficar fora da parte visível da barra, o Velair confirma a adição.
que o adicionou.

Em **Programações e Perfis** e **Modelos e predefinições**, o alfinete com uma
seta abre um menu onde pode mostrar uma das secções, as duas juntas ou nenhuma.
Um visto assinala cada secção acessível a partir dos separadores. Quando as duas
secções partilham um separador, escolha a secção inicial em **Ao abrir o
separador**. Também pode abrir cada secção diretamente no editor de menu.

As preferências de navegação ficam guardadas na sua conta do Home Assistant nesta instalação. Ao atualizar, o Velair mantém os separadores atuais, a respetiva ordem e o aspeto. Na primeira atualização para separadores personalizáveis, o Velair começa com **Programações** e adiciona separadores para as funcionalidades que já configurou. As contas novas começam com **Programações**. Pode ocultar todos os separadores opcionais.

Inicialmente, **Mais** inclui todas as secções sem separador. As listas curtas mostram os atalhos diretamente. As mais longas usam as categorias do catálogo. Por exemplo, se mostrar apenas **Programações padrão** na barra de separadores, **Programações de perfil** aparece em **Mais**. O separador combinado **Programações e Perfis** inclui ambas. Ao alterar os atalhos de **Mais**, o Velair guarda a seleção, mesmo que fique vazia. **Personalizar menu** está sempre disponível na janela. Quando fixa um atalho selecionado, ele desaparece de **Mais** enquanto estiver acessível pela barra de separadores. Volta a aparecer quando o desafixa.

Selecione **Personalizar Mais…** no editor de menu para ordenar os atalhos ou alterar o botão do cabeçalho. **Automático** usa a ordem do catálogo e agrupa as listas mais longas por categoria. Escolha **Personalizado** e use as setas para ordenar uma lista sem grupos. Voltar a **Automático** preserva a ordem personalizada para uso futuro. Em **Formato do botão**, compare **Ícone e texto** e **Apenas ícone** na pré-visualização do cabeçalho. Cada alteração fica guardada imediatamente na sua conta e mantém a seleção atual de atalhos.

Selecione **Personalizar separadores…** no editor de menu. Escolha **Ícone e
texto**, **Apenas ícone** ou **Apenas texto** para qualquer separador visível,
incluindo **Visão geral**. Use **Subir** ou **Mover para baixo** para ordenar
os separadores. Cada alteração é guardada imediatamente. Quando mostra um
separador, este passa para o fim. Ocultá-lo mantém a ordem dos restantes.
Alternar entre uma secção e ambas num grupo mantém a sua posição.

Use **Repor separadores** na mesma janela para pré-visualizar e repor os valores
predefinidos da sua conta. Esta ação repõe os separadores **Visão geral** e
**Programações**, a ordem, a apresentação e a secção inicial de cada grupo de
separadores. Os atalhos selecionados para **Mais** são mantidos. Depois, pode voltar a um editor aberto e continuar a trabalhar no
rascunho.

Se o Velair apresentar uma breve introdução após a atualização, pode fechá-la
e voltar a abri-la mais tarde em **Alterações no menu**. **Rever separadores**
abre o editor de menu e termina a introdução. Se selecionar **Não voltar a mostrar**
antes de carregar em **Ignorar**, a introdução deixa de aparecer na sua conta.

O painel da barra lateral atualiza o URL quando abre uma secção, muda de subsecção ou abre o editor de menu. Abrir ou fechar **Mais** mantém o URL atual. Atualizar a página ou abrir um URL copiado restaura a secção. Os botões Voltar e Avançar do navegador acompanham estas visitas.

| Secção | Caminho |
| --- | --- |
| Visão geral | `/velair` |
| Editor de menu | `/velair/more` |
| Programações: Predefinição | `/velair/schedules/default` |
| Programações: Perfis | `/velair/schedules/profiles` |
| Modos | `/velair/modes` |
| Modelos: Modelos | `/velair/templates/templates` |
| Modelos: Predefinições climáticas | `/velair/templates/presets` |
| [Controlo do fornecimento](shared-climate-supply.pt-pt.md) | `/velair/supply-control` |
| [Grupos de divisão](room-groups.pt-pt.md) | `/velair/room-groups` |
| Sensores | `/velair/sensors` |
| Conforto | `/velair/comfort` |
| Pré-condicionamento | `/velair/preconditioning` |
| Regresso planeado | `/velair/planned-return` |
| Diagnóstico | `/velair/diagnostics` |
| Definições | `/velair/settings` |

Use esses caminhos em ações de navegação dos painéis do Home Assistant ou acrescente-os ao endereço do seu Home Assistant para criar um ligação completo. Abrir um ligação seleciona uma secção; não ativa um modo nem altera as definições de climatização.

Por exemplo, um botão do painel pode abrir a biblioteca de predefinições climáticas:

```yaml
type: button
name: Velair climate presets
icon: mdi:thermometer-lines
tap_action:
  action: navigate
  navigation_path: /velair/templates/presets
```

Altere `navigation_path` para qualquer caminho da tabela. Isso usa a [ação de navegação de painel](https://www.home-assistant.io/dashboards/actions/) predefinição do Home Assistant. Para um favorito ou um ligação em outro aplicação, use o endereço do seu Home Assistant seguido do caminho, por exemplo, `https://your-home-assistant.example/velair/schedules/profiles`.

`/velair/schedules` abre Predefinição e `/velair/templates` abre Modelos. `/velair/preconditioning` abre Pré-condicionamento adaptativo e `/velair/planned-return` abre Regresso planeado. Os antigos caminhos `/velair/preconditioning/preconditioning` e `/velair/preconditioning/planned-return` continuam a abrir os separadores correspondentes. `/velair/overview` abre Visão geral e o caminho antigo `/velair/profiles` abre Modos. Uma subsecção desconhecida abre a subsecção predefinida do separador; um separador desconhecido abre Visão geral. Estes caminhos são normalizados sem adicionar uma entrada ao histórico.

As ligações não preservam a seleção de um termóstato, dia da semana, perfil, modelo ou predefinição específico. Alterações não guardadas não são recuperadas após atualizar a página. As confirmações de descarte existentes continuam a ser utilizadas quando a navegação descartaria alterações não guardadas; cancelar mantém a secção e o URL atuais. Os cartões Lovelace opcionais mantêm as URLs dos seus painéis.

Enquanto o painel da barra lateral está aberto, os seus separadores partilham os últimos dados confirmados pelo backend. Após o primeiro carregamento, mudar de separador não repete essa carga inicial. As atualizações continuam durante a navegação, e as confirmações existentes de alterações não guardadas continuam a aplicar-se. Atualizar a página carrega os dados novamente e não recupera rascunhos. Os cartões Lovelace opcionais usam uma sessão separada da sessão do painel. Cartões montados na mesma ligação do Home Assistant partilham o carregamento inicial e as atualizações em tempo real, mas mantêm os seus próprios controlos e alterações não guardadas. O Lovelace pode manter cartões montados quando visita outra visualização do painel, permitindo voltar sem carregá-los novamente. A sessão partilhada termina quando o último cartão é desmontado; atualizar a página inicia uma nova carga. Não é necessário alterar o YAML.

<a id="help-and-documentation"></a>
## Ajuda e documentação

Abra **Definições → Ajuda e comunidade** para consultar a documentação, relatar um problema no GitHub Issues ou partilhar perguntas e sugestões em Discussions. Use o ícone de ajuda ao lado do título de uma secção ou à direita de uma opção de submenu para abrir uma explicação breve e a ligação **Abrir guia**. Abrir a ajuda de uma opção de submenu não a seleciona nem alteras suas edições. A explicação e o guia correspondem àquela opção, mesmo quando ela não é a secção ativa. Em Definições, o ícone de ajuda de **Ajustes externos** também oferece o respetivo guia. Os ícones de ajuda usam o mesmo símbolo de interrogação e ganham destaque ao passar o ponteiro do rato; os ícones de informação continuam a oferecer explicações breves sobre os campos. Feche a janela de ajuda com o seu botão de fechar, Escape ou um clique fora dela; o foco do teclado volta ao ícone de ajuda.

As explicações breves continuam disponíveis dentro do Velair em todos os idiomas de interface suportados, inclusive sem ligação com a Internet. As ligações dos guias usam o idioma do seu Home Assistant quando há uma tradução disponível e recorrem ao inglês individualmente para cada guia. O ligação só mostra **Em inglês** quando o inglês é usado por não existir uma tradução no seu idioma. Os guias traduzidos mostram o estado de sincronização com o original e de revisão linguística, com um ligação para o original em inglês quando há alterações pendentes. Builds de versões publicadas abrem a documentação da tag correspondente à versão; builds de desenvolvimento abrem a documentação atual de `main`. As ligações de documentação e comunidade abrem o GitHub num novo separador e só precisam de acesso à Internet quando são abertos; eles não enviam diagnósticos nem definições locais automaticamente.

<a id="concepts"></a>
## Conceitos

O Velair gere programações para as entidades `climate.*` selecionadas na configuração da integração. Cada entidade selecionada é uma zona de climatização gerida.

Uma programação é formada por blocos distribuídos pelos dias da semana. Um bloco começa a uma hora específica e pode:

- definir uma temperatura-alvo, opcionalmente com um modo HVAC e opções de climatização suportadas, como modo de ventilação, modo predefinição, oscilação, oscilação horizontal ou humidade-alvo;
- definir uma ou mais opções de climatização suportadas sem enviar uma temperatura-alvo nem alterar o modo HVAC;
- alterar apenas o modo HVAC e deixar a temperatura-alvo sob o controlo do aparelho;
- desligar a entidade de climatização.

Um bloco permanece ativo até o início do próximo bloco da programação semanal. Isso inclui a meia-noite e os dias sem blocos: antes do primeiro bloco de um dia, o Velair mantém o bloco mais recente de um dia anterior. A linha temporal mostra esse período herdado separadamente, deixando claro onde o bloco foi configurado originalmente.

<a id="external-adjustments-and-manual-adjustment"></a>
## Ajustes externos e ajuste manual

Cada zona pode escolher o que o Velair faz quando seu modo HVAC ou temperatura de ajuste muda fora do Velair, por exemplo, por um cartão de climatização do Home Assistant, um controlo remoto infravermelho ou outra automação. Configure **Ajustes externos** na linha de cada termóstato gerido em **Definições**:

- **Manter automático** é a opção predefinida e reaplica a intenção de controlo atual do Velair.
- **Até ao próximo bloco** respeita o ajuste até começar o próximo bloco efetivo.
- **Durante um período** retoma após o número de minutos configurado.
- **Até ser retomado** aguarda uma ação explícita.

Enquanto o Velair cede o controlo, Visão geral seleciona **Ajuste manual** no controlo permanente Automático/Manual. Isso não é o modo **Manual** do Velair: o modo Manual descreve como os perfis foram selecionados, enquanto Ajuste manual descreve quem controla um termóstato naquele momento. Retomar reaplica a programação do perfil ativo, a programação Predefinição ou outra intenção de controlo atual do agendador. Outros motivos independentes de pausa continuam a aplicar-se.

Visão geral seleciona **Agendamento automático** enquanto o Velair controla o termóstato. Selecione **Ajuste manual** para manter o estado atual sem precisar de alterar o aparelho primeiro; isso usa a política manual já guardada em Definições. Se **Manter automático** estiver guardado, uma ação manual explícita mantém o controlo manual até a retoma, sem alterar essa configuração. Execute `velair.enter_manual_adjustment` apenas com o ID da entidade de climatização para capturar o estado atual de aquecimento, arrefecimento, desligado ou intervalo nativo com a política guardada.

Com **Manter automático**, o Room Assist recalcula e reaplica a temperatura-alvo pela qual é responsável. Com uma política manual, ele cede o controlo sem restaurar a sua correção programada. São suportadas tanto temperaturas únicas quanto intervalos nativos.

O guia completo explica os limites de deteção, cada política, ajustes repetidos, perfis e modos, prioridade de reforços e pausas, comportamento após reinício, YAML exato de serviços/eventos e exemplos cronológicos passo a passo. Consulte [Alterações externas e ajuste manual](manual-control.pt-pt.md).

O Velair calcula os próximos eventos no backend e agenda callbacks únicos no momento exato pelo Home Assistant. O frontend recebe atualizações do backend por WebSocket, sem precisar de consultas contínuas.

Durante um episódio de Regresso planeado, Visão geral mostra um resumo compacto da casa com a origem semanal ou pontual, o processo atual e o horário aplicável de confirmação ou chegada. Usa o fundo habitual de cartão do tema, com borda violeta discreta e ícone principal de regresso; outros ícones mantêm a cor do texto ao redor. Um regresso futuro aceite adiciona contagens de preparação como ícones com ajuda por rato, teclado e toque. Saídas confirmadas mostram uma linha do tempo compacta apenas de leitura com horários e Modos de saída/chegada, ao lado do resumo quando há espaço ou abaixo em contentores estreitos. O seu botão de navegação abre o separador Regresso planeado; o resumo não duplica os controlos de saída. Uma ocorrência pode permanecer visível mesmo sem saída em curso.

Cada termóstato afetado mostra um indicador violeta de Regresso planeado quando o backend informa que a configuração de ausência ou a preparação para a chegada controla a zona naquele momento. O seu estado normal de funcionamento, perfil e informações do Room Assist continuam visíveis. Horários futuros de preparação são previsões, não um sinal de controlo ativo. Controlo manual, reforços, pausas independentes, programação interrompida e execução externa mantêm a sua prioridade. Um termóstato que apenas mantém a programação Predefinição em um modo de ausência personalizado não recebe um indicador de ausência. O indicador descreve a intenção de controlo; não comprova que um comando foi entregue com sucesso nem que a divisão atingiu a temperatura-alvo.

As informações de preparação são separadas desse indicador de autoridade: cada equipamento pode mostrar seu estado de espera, preparação, alvo atingido, suspensão, indisponibilidade ou ação apenas na chegada, início estimado, alvo de chegada e motivo relevante mesmo quando ainda segue Ausente. Estimativas ausentes não são substituídas por horários inventados. Regressos inativos não mantêm uma prévia futura de preparação.

Em **Definições → Dispositivos de climatização e grupos**, as linhas aparecem inicialmente recolhidas. Selecione vários nomes para ver as definições em simultâneo ou utilize **Expandir todos** e **Recolher todos**. A opção **Passos da travagem Elevada** aparece quando o Room Assist está ativado nessa zona. Selecione **Reordenar** para arrastar as linhas pelas pegas ou movê-las com as setas. O Velair guarda cada movimento. Ao selecionar **Concluído**, as linhas que estavam abertas voltam a expandir-se.

Se a central coloca os comandos em fila de espera, expanda a zona e desative **Novas tentativas automáticas de envio** em **Comportamento**. A opção está ativada por predefinição nas zonas controladas localmente. Os membros de um grupo de divisão partilham a mesma definição. O Velair continua a verificar a confirmação e apresenta o resultado em [Diagnóstico](diagnostics.pt-pt.md). Para saber o que acontece quando a ligação é restabelecida, consulte [Envio resiliente de comandos de climatização](resilient-climate-delivery.pt-pt.md).

Quando um termóstato gerido não publica `target_temp_step`, a sua linha em **Definições** mostra **Degrau** (incremento de temperatura). O Velair usa `1` por predefinição e permite informar o incremento positivo real do aparelho. Ele memoriza o último incremento válido informado pelo Home Assistant, para que uma entidade que deixe de publicá-lo não invalide temperaturas-alvo decimais existentes. Um incremento publicado no momento sempre tem prioridade. Guardar um valor manual enquanto o atributo está ausente substitui o valor memorizado como alternativa. Se a entidade voltar a publicar um incremento, o Velair memoriza essa nova escala, embora a alternativa manual continue armazenada.

Se o termóstato aceitar 68 °F, mas o Velair alterar esse valor para 68,1 °F, selecione **Comparar exemplos** em **Alinhamento do incremento de temperatura** em **Definições → Dispositivos de climatização e grupos**. **Mínimo do dispositivo** mantém o comportamento atual. **Zero** usa múltiplos do mesmo incremento. O seletor só aparece quando os resultados são diferentes. Consulte [Alinhamento do incremento de temperatura](temperature-units.pt-pt.md#temperature-step-alignment).

A secção **Diagnóstico** do painel fornece uma visão apenas de leitura do agendador e de cada zona, um histórico limitado à execução atual e um relatório JSON com dados sensíveis removidos para anexar a relatos de problemas. Não adiciona consultas periódicas nem depende do Recorder. No computador, as colunas do registo de execução podem ser redimensionadas durante a sessão atual; as suas larguras voltam aos valores predefinidos quando o painel é recarregado e nunca são persistidas. No telemóvel, os mesmos eventos usam um layout compacto e responsivo em vez dos controlos de redimensionamento.

Diagnóstico também mostra o estado do regresso planeado da residência e a participação efetiva do termóstato selecionado, a sua estimativa de preparação e eventuais motivos de suspensão. Uma rotina semanal desativada é independente da disponibilidade de regressos pontuais. A categoria **Regresso planeado** do histórico regista planeamento aceite, confirmação, saída, ajustes de chegada, inícios de preparação, conclusão, cancelamento e erros. Ela partilha o limite existente de 100 eventos e é limpa ao reiniciar; as preferências de categorias continuam guardadas. Atualizar qualquer uma das visualizações não adiciona entradas ao histórico. Os relatórios incluem esse contexto, removendo identificadores de modos e perfis mesmo quando IDs de entidades são incluídos explicitamente.

<a id="home-assistant-entities"></a>
## Entidades do Home Assistant

O Velair cria entidades persistentes no Home Assistant que complementam os seus eventos de automação transitórios:

- **Próximo evento agendado** é um sensor de data e hora da primeira ação pendente do Velair. Os seus atributos incluem todos os eventos no mesmo horário, o horário calculado de aplicação e o horário-alvo original quando o pré-condicionamento adaptativo inicia um bloco antecipadamente.
- **Estado do agendador** descreve se o Velair está ocioso, programado, sob uma sobreposição ou pausado. Os seus atributos incluem o modo global e o vencimento da pausa. Detalhes de eventos futuros e substituições temporárias por zona continuam nos seus sensores dedicados para evitar duplicar o histórico do Recorder.
- **Estado de diagnóstico** é um sensor de diagnóstico enumerado com os estados `ok`, `warning` e `error`. Ele expõe apenas atributos compactos: estado do agendador, contagens de unidades saudáveis/com aviso/com erro, contagens de problemas e códigos de problemas ativos. Assim, a situação atual fica disponível para painéis e automações acionadas por estado sem expor o texto bruto das exceções.
- **Temperatura-alvo ativa** é criada para cada termóstato gerido. Ela expõe a temperatura-alvo que o Velair gere no momento, incluindo reforços e blocos já iniciados pelo pré-condicionamento adaptativo. A sua unidade acompanha a entidade de climatização. Para um intervalo nativo `heat_cool`, o seu estado numérico único fica indisponível, pois não existe um único valor correto; use os atributos `target_temp_low` e `target_temp_high`.
- **Programação da zona** segue a programação semanal durante pausas, ajustes manuais e o Reforço. Use [o bloco atual e a próxima alteração](sensors.pt-pt.md#zone-schedule) num painel ou controlador separado.
- **Condição ambiental** é criada para cada termóstato gerido. Ela expõe estados legíveis como confortável, frio, húmido ou quente e húmido. Mantém a qualidade dos dados e os IDs das entidades de origem como atributos compactos, sem copiar as leituras originais de temperatura ou humidade.
- **Oportunidade de ventilação** é criada para cada termóstato gerido. Expõe uma avaliação enumerada, conservadora e observacional de se o ar externo pode aproximar a divisão da zona de conforto configurada. Não abre janelas nem controla a climatização.
- **Qualidade do ar** é criada para cada termóstato gerido e mantém a avaliação independente de CO2: boa, elevada, ruim, indisponível ou não monitorizada.
- **Ajuste temporário** mostra se o termóstato está sem sobreposição, com um reforço ativo ou com uma pausa de zona ativa.
- **Controlo** é criado para cada termóstato gerido e expõe se o controlo local é `automatic`, se há um ajuste manual ativo ou se um fornecedor externo de programações é responsável pela execução física. Os seus atributos fornecem o contexto atual do agendador, perfil, modo e ajuste manual. Uma exceção explícita de perfil acrescenta `profile_override: true`.
- **Diagnóstico de entrega** é criado para cada termóstato gerido como sensor de diagnóstico desativado por predefinição. Ele expõe o resultado mais recente da entrega de comandos de climatização na execução atual e a última temperatura-alvo cuja sequência completa de serviços foi aceita pelo Home Assistant, sem texto bruto de erros nem afirmações sobre o que o aparelho físico fez.
- **Início do pré-condicionamento** é um sensor de data e hora com o início calculado do próximo bloco antecipado ou do bloco antecipado ativo. Os seus atributos incluem horário-alvo programado, antecedência, direção, origem do modelo, temperatura-alvo e modo HVAC.
- **Room Assist** expõe o seu estado de execução atual e um contexto compacto da temperatura-alvo, sem duplicar as leituras originais da divisão e do termóstato.
- **Programação automática** e **Modo** são as entidades de controlo editáveis do Velair. Desativar Programação automática interrompe a programação indefinidamente; ativá-la retoma a programação ativa. Selecionar um modo personalizado ativa os seus perfis associados, enquanto **Predefinição** limpa o conjunto ativo. **Manual** indica que nenhum modo personalizado descreve todo o conjunto de perfis efetivos. Com exceções de zona, `base_mode_id` e `base_mode_name` mantêm o modo base. Os atributos em tempo real também mostram os IDs dos perfis de base e efetivos e as exceções existentes. O Velair o mostra, em vez de oferecê-lo como ação. Use a ação `velair.pause` quando precisar de uma pausa temporária com duração definida.

Essas entidades reutilizam os dados do backend, recebem atualizações via dispatcher e não consultam o Home Assistant periodicamente. Os eventos são úteis para reagir a transições; as entidades são úteis quando uma automação ou um painel precisa consultar o estado atual. O Room Assist pode ajustar a temperatura-alvo enviada após a aceitação da temperatura de controlo; use o sensor dedicado **Room Assist** para obter o contexto desse ajuste aplicado. Consulte [Referência dos sensores](sensors.pt-pt.md) para a lista completa dos sensores do Velair, seus principais atributos e exemplos. Consulte [Sensores de controlo e entrega da zona](zone-sensors.pt-pt.md) para os detalhes dos contratos de controlo, conforto, ventilação e entrega.

Quando um termóstato é removido das opções da integração Velair, os seus sensores de zona gerados são removidos do registo de entidades do Home Assistant ao recarregar. As entidades globais do Velair e as entidades de outras integrações não são afetadas. Adicionar o termóstato novamente recria os seus sensores com IDs únicos determinísticos.

O Home Assistant escolhe nomes de entidades traduzidos a utilizar o idioma do backend quando a entidade é criada pela primeira vez. Alterar apenas o idioma da interface de um utilizador não renomeia entradas existentes no registo. As entidades existentes podem ser renomeadas manualmente pelo Home Assistant sem alterar o seu comportamento no Velair.

<a id="open-velair"></a>
## Abrir o Velair

Após a configuração, o Velair aparece na barra lateral do Home Assistant.

O painel da barra lateral é a interface recomendada. O cartão Lovelace opcional é útil para incorporar painéis específicos do Velair a um painel existente.

Nos painéis do tipo Secções, os cartões do Velair usam altura automática para que os controlos expandidos, as zonas adicionais e o texto em várias linhas reservem espaço acima do cartão seguinte. Se um cartão existente continuar a sobrepor outro após a atualização, verifique o seu YAML no painel: remova um valor numérico de `grid_options.rows` ou altere-o para `auto`. As opções de disposição guardadas têm prioridade sobre as predefinições do cartão:

```yaml
grid_options:
  columns: 12
  rows: auto
```

A lista de próximos eventos de Visão geral e os cartões de próximos eventos do dashboard mostram a próxima mudança de controlo projetada para cada equipamento gerido, incluindo preparação estimada e transições de chegada durante um Regresso planeado confirmado. Todas as linhas partilham um layout compacto de nome/origem/horário/ação/HVAC, sem subtítulo de estado abaixo do nome. A ajuda informativa final explica a fase e, quando o regresso tem prioridade, mostra o Modo de chegada, detalhes de suspensão e referência semanal atual. A ajuda abre por rato, foco ou toque. Suspensões explicam bloqueios de maior prioridade em vez de prometer um início bloqueado. Sensores existentes de próximo evento e vistas dedicadas de antecipação semanal mantêm seu significado semanal. Essa previsão é informativa; não muda a execução do agendador nem confirma o envio aos dispositivos.

A visão geral das zonas usa cartões compactos e responsivos para mostrar o que o Velair e o equipamento fazem agora em cada ambiente. Quando a entidade informa `hvac_action`, o resumo usa seu valor atual de aquecimento, arrefecimento, desumidificação, ventilação, ocioso, desligado, pré-aquecimento ou descongelamento como estado principal. O mesmo resumo identifica então o estado do Velair — programado, manual, reforço, pausa, pré-condicionamento ou automação desligada —, modo HVAC informado e horários relevantes, sem repetir a atividade em outro indicador. Se `hvac_action` estiver ausente ou for inválido, o cartão identifica um modo ativo de aquecimento ou arrefecimento como pedido e indica **Atividade não comunicada**. Se o equipamento comunicar que está desligado, essa informação prevalece sobre uma atividade anterior. O título apresenta **Desligado · Room Assist**, **Desligado · Manual** ou **Desligado · Programação** quando os dados de controlo confirmam a causa. Nos restantes casos, apresenta **Desligado** com **Motivo não identificado**. Quando o Room Assist desliga o equipamento, o cartão mostra o limiar de reativação, se estiver disponível. As proteções de tempo mínimo ligado ou desligado apresentam **A aguardar a desativação** ou **A aguardar o reinício**, com o tempo restante até ser possível a próxima ação de controlo. O aquecimento ou arrefecimento comunicado continua visível durante a espera. O tempo refere-se à proteção do modo comandado. O funcionamento do compressor e o arranque dependem do equipamento.

Cada cartão apresenta primeiro o nome e o ID da entidade, seguidos pelo Perfil ativo e pelos indicadores de Room Assist, Conforto, ar e dados. Em cartões muito largos, estes indicadores e o resumo compacto partilham o cabeçalho. Em ecrãs de telemóvel e vistas compactas do Lovelace, o nome e o estado ficam lado a lado enquanto houver espaço. Em cartões muito estreitos, o estado passa para baixo do nome. Os indicadores de Perfil e Conforto ocupam a linha inteira por baixo. Etiquetas de Perfil, regresso, Room Assist e Conforto/ar/dados partilham tipografia compacta e uma divisão entre ícone/rótulo e valor. Regresso usa roxo discreto; destaques de Conforto continuam distinguindo normal, informação, aviso e erro. Valores longos podem ser encurtados visualmente para preservar a altura compacta; o texto completo permanece disponível por ajuda de rato, foco ou toque. O resumo usa ícone consistente, texto equilibrado e destaque discreto de atividade, sem título fixo ou selo decorativo externo. Quando Room Assist está ativo ou mantendo a temperatura, os detalhes se agrupam em Temperatura (termóstato e depois sensor), Ponto de ajuste (termóstato e depois programação) e Desvio, considerando a direção. Valores ausentes são omitidos. Indicadores neutros são discretos; a cor de aviso é reservada para condições que exigem atenção.

Quando uma predefinição guardada do Velair define o objetivo atual, **Visão
geral** mostra um ícone de termómetro neutro junto desse objetivo. O ícone
identifica uma predefinição da biblioteca, independentemente do modo de
predefinição nativo do dispositivo. Em **Configuração ativa**, o **Diagnóstico**
agrupa o nome e a chave de automação selecionável em **Predefinição do Velair**.
Os blocos com definições diretas não têm um marcador de predefinição, mesmo
quando a temperatura coincide com a de uma predefinição guardada. O Reforço,
o Ajuste manual, as pausas e a execução externa não conservam a predefinição
programada anterior.

**Próximos eventos** e **Regresso planeado** usam o mesmo ícone junto de cada
objetivo ou ação futura. A predefinição pode ser diferente da que está ativa
agora. Um intervalo tem um único ícone para ambos os limites. O cartão do
termóstato não apresenta o marcador de predefinição do Velair.

Passe o rato sobre o ícone, toque nele ou dê-lhe foco com o teclado para ver
**Predefinição: nome completo** na ajuda contextual habitual. O ícone ajusta-se
ao tamanho do objetivo adjacente. Não exibe o nome nem fica sublinhado ao
passar o rato. Feche a ajuda com Escape ou carregue fora dela. Se a temperatura
solicitada ajustada de uma divisão agrupada diferir da temperatura-alvo nominal
da predefinição, a ajuda também indica essa temperatura-alvo nominal. Os
objetivos de desligar, apenas de modo ou apenas de opções
mostram a respetiva ação junto do ícone em vez de uma temperatura residual do
dispositivo. O Diagnóstico mostra o nome abreviado a um máximo de 24 carateres
visíveis, incluindo as reticências, com a chave de automação completa e
selecionável por baixo. A ajuda mostra o nome completo. A apresentação não
altera o nome guardado nem a chave de automação.

O cartão Lovelace suporta os seguintes valores de `view`:

- `climate`;
- `climate-everyday`;
- `overview-status`;
- `overview-boosts`;
- `overview-events`;
- `overview-timeline`;
- `overview-zones`;
- `active-setup`;
- `schedules`;
- `sensors`;
- `comfort`;
- `preconditioning`;
- `planned-return`;
- `supply-live`;
- `diagnostics`.

<a id="supply-live-status-card"></a>
### Cartão de estado em direto do fornecimento

Escolha a vista `supply-live` no editor visual e selecione pelo nome um fornecimento configurado no controlo de fornecimento. O cartão integra o mesmo monitor só de leitura do painel lateral: leituras do backend, valores pretendidos, histerese e procura de aquecimento ou arrefecimento, com um climate por linha e altura adaptada ao conteúdo. Recebe atualizações em direto enquanto estiver montado, mesmo fora da área visível; remover o cartão termina a subscrição. Não altera o fornecimento nem as suas regras.

O editor guarda o ID interno estável do fornecimento em `supply_id`. Neste exemplo, substitua `boiler` pelo ID guardado pelo editor; não é um ID de entidade `switch.*` nem de grupo de divisão. Nenhum fornecimento é selecionado automaticamente. Se o selecionado for eliminado, o cartão pede que escolha outro em vez de mudar para o primeiro disponível.

```yaml
type: custom:velair-card
view: supply-live
supply_id: boiler
supply_show_header: true
supply_show_connection: true
supply_show_switch_state: true
supply_show_room_count: true
supply_show_legend: true
supply_show_demand_description: true
```

As seis opções de apresentação têm o valor `true` por predefinição. Defina uma opção como `false` para ocultar essa informação habitual. O campo opcional `title` substitui o título predefinido quando o cabeçalho é apresentado.

| YAML | Informação |
| --- | --- |
| `supply_show_header` | Cabeçalho |
| `supply_show_connection` | Indicador de ligação em direto |
| `supply_show_switch_state` | Estado do interruptor |
| `supply_show_room_count` | Número de divisões que solicitam fornecimento |
| `supply_show_legend` | Legenda do gráfico |
| `supply_show_demand_description` | Descrição habitual da procura, como Procura estimada |

O carregamento, os erros, a desconexão, a suspensão, o estado desconhecido do interruptor ou da procura e as esperas em curso continuam visíveis mesmo com todas as opções desativadas. Ocultar informação habitual não oculta condições que afetam a interpretação das leituras.

<a id="planned-return-card"></a>
### Cartão de regresso planeado

Adicione a qualquer painel os mesmos controlos de regresso da residência usados na barra lateral:

```yaml
type: custom:velair-card
view: planned-return
```

Para uma saída normal pendente, uma linha de temporizador explica a verificação de casa vazia e mostra o prazo definido pelo backend no horário local do Home Assistant. A configuração de ausência só é ativada após a confirmação, se todas as fontes ainda indicarem ausência. Não há contagem decrescente em tempo real nem linha temporal da saída antes da confirmação. Com **Aplicar configuração de ausência agora**, Ausente e a sua linha temporal começam imediatamente; a confirmação da saída condiciona separadamente o regresso automático por presença, enquanto a preparação e a chegada programadas permanecem ativas.

O editor visual do cartão chama essa visualização de **Regresso planeado**. Ela mostra apenas os controlos compactos de **Regresso pontual** (regresso pontual), com as contagens de fontes ocupadas, vazias e desconhecidas no canto superior direito do cabeçalho. O atraso guardado de confirmação de ausência aparece ali apenas antes de uma ausência ativa confirmada. Sem fontes de ocupação guardadas, esses indicadores são omitidos: **Planear regresso** (planear regresso) confirma explicitamente a saída e ativa a ausência imediatamente, sem espera. A chegada guardada continua a controlar a preparação e a ativação da configuração de destino; o Velair não consegue detetar a chegada física sem fontes. Fontes configuradas desconhecidas/indisponíveis mantêm a sua espera normal, a menos que **Aplicar configuração de ausência agora** esteja selecionado, e a rotina semanal exige fontes. Defina uma data e um horário futuros de regresso antes de sair ou enquanto estiver fora. Um episódio ativo oferece apenas **Cancelar** e **Alterar chegada**. Cancelar interrompe a automação de regresso e restaura a seleção anterior de modo/perfis após a saída confirmada ou uma aplicação manual imediata de Ausente, mesmo antes da confirmação da saída monitorizada. Uma confirmação normal pendente não altera a seleção. Por exemplo, partindo de Conforto com um atraso de cinco minutos: cancelar após dois minutos mantém Conforto ativo; cancelar depois de aplicar Ausente restaura Conforto e os seus perfis originais. Consulte os [exemplos de cancelamento](planned-return.pt-pt.md#cancelling-a-return-examples), incluindo inícios sem sensores, edições de chegada e seleções explícitas de modo. Após a conclusão ou o cancelamento do regresso, o cartão mostra um novo formulário de data/hora, mesmo que a presença da residência ainda indique que todos estão fora. **Planear regresso** permanece visível, mas desativado quando a configuração guardada ou o agendador está indisponível. A barra lateral usa os mesmos botões Cancelar/Alterar chegada e o novo formulário de planeamento. Apenas os indicadores finais de ocupação/atraso são específicos do cartão; a barra lateral mantém a configuração completa de semana, presença e preparação. Ambas as interfaces mostram um subtítulo compacto da fase junto ao título, com ajuda contextual que explica a fase. Durante a confirmação, o título do processo fornece esse contexto. Antes da saída confirmada, um ícone de chegada acessível e o rótulo **Chegada prevista** (chegada prevista) identificam o regresso guardado, alinhados com o título/estado; o seu valor guardado é um marcador compacto clicável, sem lápis nem sublinhado. O gráfico confirmado usa uma superfície de chegada escura semelhante a um campo, com a mesma tipografia da saída, sem lápis nem sublinhado. Ambos abrem o mesmo editor de chegada. O botão azul **Voltar**, com seta à esquerda na linha de ações do editor, descarta a edição de chegada e o fecha localmente, restaurando a última chegada guardada. Seu aviso e a proteção de navegação são limpos; definições independentes não guardadas da rotina continuam protegidas. Reabrir começa pelo valor guardado. O sucesso fecha o editor, enquanto falhas ao guardar e atualizações em tempo real preservam o rascunho. Os valores de saída e chegada usam a mesma tipografia; Cancelar é uma ação compacta vermelha com texto branco, abaixo dos dados do episódio à esquerda, exibida apenas quando o regresso ativo pode ser cancelado e o seu editor está fechado. Durante a edição, **Voltar** fecha o editor à esquerda e Alterar chegada permanece à direita, com uma superfície verde compacta. Voltar e Alterar chegada têm superfícies visíveis de 32 pixels dentro de áreas de toque de 44 pixels. Os indicadores de ocupação do cartão permanecem no canto superior direito do cabeçalho; o indicador de atraso desaparece após a saída confirmada.

Configure fontes de ocupação, modos, confirmação de ausência e rotina semanal no separador **Regresso planeado** na barra lateral. O cartão usa essa configuração guardada da residência; não expõe campos de configuração nem o interruptor da rotina semanal. Filtros de exibição de termóstatos não limitam esse cartão da residência. Os controlos do painel e da barra lateral atualizam o mesmo episódio no backend; rascunhos de chegada permanecem locais em cada cartão aberto até serem enviados.

Durante uma ausência confirmada, os horários de saída guardada e chegada editável ficam acima da linha do tempo; os rótulos dos Modos de ausência e regresso ficam abaixo. Ajudas da saída, ícone de chegada e Modos explicam o significado por rato, foco ou toque. A data de chegada permanece um botão separado de edição. Uma marca vertical neutra Agora indica o tempo UTC decorrido e se alinha ao fim da linha colorida. Datas aparecem quando as extremidades correspondem a dias diferentes no fuso do Home Assistant. Editar um rascunho de chegada não move a extremidade até a aceitação. Estados pendentes e finais ou falta de saída confirmada não têm linha do tempo em movimento. Um episódio ativo com erro e dados válidos de saída mantém linha do tempo e cancelamento. O relógio local atualiza uma vez por minuto enquanto visível e ativo; não consulta o Home Assistant periodicamente.

Equipamentos adaptativos elegíveis têm pontos coloridos individuais de preparação e ajudas correspondentes de nome/início estimado. Pontos sobrepostos partilham um círculo segmentado. Ambientes suspensos, já no alvo, indisponíveis e apenas de chegada não recebem pontos. A legenda do cartão da casa começa numa linha; +N expande outros ambientes dentro do cartão, e Mostrar menos recolhe. Atualizações normais preservam a expansão; mudar chegada guardada, destino ou episódio a redefine. Etiquetas de preparação da casa mantêm contagens e detalhes de chegada/primeiro início nas ajudas contextuais. Contadores de presença, atraso e fase atual também têm ajuda por teclado e telemóvel. Configuração semanal, lista de fontes e detalhes completos de preparação permanecem na barra lateral. Preparação estimada e tempo decorrido não confirmam operação física HVAC nem progresso térmico.

<a id="everyday-climate-card"></a>
### Cartão de termóstato para o dia a dia

No editor de cartões do Velair, escolha **Termóstato: utilização diária**. Cada uma das cinco secções resume as escolhas atuais. Abrir uma secção fecha a anterior. Comece por **Termostatos neste cartão** para selecionar e ordenar os termóstatos.
Use **Controlos e comportamento** para definir permissões, botões de temperatura e ações. Em **Informação e indicadores**, escolha o que mostrar e organize os ícones no fim da secção. **Programação** e **Aspeto** permitem configurar a linha temporal, o próximo evento, o fundo e o rodapé.
Para fontes e cores, consulte [Personalizar o cartão «Utilização diária» com card-mod](#styling-everyday-with-card-mod).

O primeiro da lista abre por predefinição. Com dois ou mais, a lista ocupa
uma linha com deslocamento por predefinição. Quando os nomes não cabem na linha, o termóstato
ativo fica no centro do cartão. Deslize ou arraste a lista para selecionar o
termóstato mais próximo do centro quando o deslocamento terminar. As setas
permitem avançar ou recuar um termóstato de cada vez. Na disposição de várias
linhas, selecione um termóstato premindo o respetivo nome.

Deslize o dedo para o lado ou arraste com o botão esquerdo do rato em qualquer parte do cartão, incluindo a linha temporal, os controlos, as margens e o logótipo. Largue para mudar um termóstato de cada vez. Toque ou clique num bloco da linha temporal para ver os detalhes. O gesto vertical continua a deslocar o painel. O seletor de termóstatos, o painel expandido de Reforço rápido, as janelas de contexto, os menus abertos e as caixas de diálogo mantêm os seus próprios gestos.

Quando há apenas
um termóstato, o nome fica centrado acima da temperatura-alvo por predefinição. Se o painel já mostrar o nome da divisão, desative **Mostrar nome do termóstato** em **Termostatos neste cartão** (`everyday_show_name: false`). O cartão mantém o nome personalizado e mostra sempre o seletor quando adicionar um segundo termóstato.

Se o arranque demorar, o cartão mostra **A ligar ao Velair…**. Depois de carregar a programação, aguarda até oito segundos até que o primeiro termóstato do cartão informe o estado. Um termóstato desligado já conta como pronto.

Se um termóstato estiver indisponível, ainda é possível selecionar outra divisão. O cartão oculta os controlos e as leituras dessa divisão e mantém visíveis a linha temporal e o próximo evento, se conhecidos. Os controlos voltam automaticamente quando o termóstato volta a ligar-se. Se o próprio Velair estiver inacessível ou o pedido inicial demorar mais de dez segundos, use **Tentar novamente** para pedir a programação de novo.

Com dois ou mais termóstatos, ative **Mostrar atividade junto aos nomes dos
termóstatos** para ver quais estão a aquecer, arrefecer ou em repouso. Os
pontos seguem a mesma atividade comunicada que determina o halo da temperatura.
Por predefinição, o aquecimento e o pré-aquecimento aparecem a laranja, o arrefecimento a azul
e o repouso a cinzento. Um ponto só com contorno indica um termóstato desligado
ou indisponível.

Com dois ou mais termóstatos, use **Transição entre termóstatos** junto a
**Disposição da lista de termóstatos**. Por predefinição, no **Deslizamento por
arrasto**, o termóstato adjacente acompanha o gesto de deslizar ou arrastar.
Percorra pelo menos 24% da largura do corpo do cartão antes de largar para
mudar de termóstato, ou selecione um nome para efetuar o deslizamento completo.
Em **Deslizamento em sentidos opostos**, os dois termóstatos deslocam-se em
direções opostas e mudam de opacidade. **Zoom suave** apresenta o termóstato
selecionado com uma pequena variação de tamanho.

Em todas estas animações, o destaque passa para o nome da nova divisão no fim da transição. Se a lista permitir deslocamento, o nome selecionado fica centrado. Os blocos da programação e o próximo evento aparecem gradualmente, enquanto a escala de tempo permanece fixa. **Sem animação** muda
imediatamente, tal como a preferência do dispositivo por movimento reduzido.
Cartões guardados com **Subtil** ou **Mais visível** usam **Deslizamento por
arrasto**. Os guardados com **Instantâneo** usam **Sem animação**.

Use **Nomes dos termóstatos neste cartão** para definir um nome mais curto para
cada termóstato.

```yaml
type: custom:velair-card
view: climate-everyday
entities:
  - climate.living_room
  - climate.bedroom
everyday_show_thermostat_activity: true
everyday_thermostat_names:
  climate.living_room: Living room
everyday_humidity_entities:
  climate.living_room: sensor.living_room_humidity
```

O número maior mostra a temperatura-alvo. As leituras mais pequenas mostram a
temperatura e a humidade. Em **Temperatura, humidade e Conforto**, abra **Sensores de humidade**.
O campo **Origem da humidade** tem a opção **Automático** selecionada por
predefinição para cada termóstato. O cartão usa a origem de humidade do Conforto quando esta função
monitoriza a humidade do termóstato, incluindo a origem de reserva quando está
em uso. Nos restantes casos, usa a leitura do termóstato. A opção **Automático**
apresenta o nome e o ID de entidade da origem. O ID selecionado aparece como **Origem** por cima de cada seletor, junto ao nome do termóstato quando o cartão mostra vários. O botão de informação explica como é escolhida.

Pode selecionar um sensor do Home Assistant para este cartão. Os sensores já
selecionados têm prioridade até voltar a escolher **Automático**. O cartão
apresenta um traço quando a origem não fornece uma leitura utilizável.
Se o Conforto estiver ativo, aparece um ícone colorido de sofá na linha das
leituras. Passe o cursor sobre o ícone ou toque-lhe para ver o estado atual.

Em **Temperatura, humidade e Conforto**, escolha as leituras e o ícone do
Conforto a apresentar. Em **Indicadores de estado**, escolha se
pretende apresentar Room Assist, pré-condicionamento, erros e ajustes
temporários ativos. Passe o cursor sobre um indicador ou toque-lhe para ver
os pormenores. Os indicadores aparecem quando a função está ativa e tem um
estado a apresentar.

Em **Janelas e portas**, use **Apresentação das janelas** para escolher **Nenhum**, **Janelas abertas**, **Janelas fechadas** ou **Janelas abertas e fechadas**. Abra **Configurar contactos** para escolher os contactos de janelas ou portas de cada termóstato. Selecionar **Nenhum** oculta a lista e mantém as escolhas. Os contactos da área do termóstato no Home Assistant aparecem primeiro, com o nome, a área e o ID de entidade. O cartão apresenta um ícone e uma contagem para cada grupo ativado com contactos correspondentes. Passe o ponteiro ou toque no ícone para ver os nomes. Os contactos indisponíveis ficam excluídos das duas contagens. Os indicadores são informativos. Uma automação separada ou o [blueprint de pausa por janelas abertas](blueprints/pause-zone-for-open-windows.pt-pt.md) pode colocar o termóstato em pausa.

Em **Informação e indicadores**, use **Disposição da informação** para organizar as leituras e os indicadores em linhas para todos os termóstatos do cartão. Por predefinição, a primeira linha mostra a temperatura, a humidade, o Conforto e as contagens de janelas ativas. Os outros indicadores aparecem abaixo. O modo do termóstato fica ao lado de **Controlos**, salvo se escolher outra opção em **Apresentação do modo**.

O editor mostra exemplos dos itens ativados para que possa posicionar um aviso ou um Reforço mesmo quando estiver inativo. Arraste um item para outra posição ou selecione-o para ver as setas abaixo da pré-visualização. Também pode usar as setas do teclado. Prima Esc ou selecione o botão de fecho para terminar.

**Adicionar linha** cria uma linha vazia. Use o botão de fecho para a remover. Selecione um item e escolha **Unir linhas** para unir a linha do item à anterior. A primeira linha une-se à segunda. **Repor** repõe a ordem sem alterar a visibilidade dos itens nem a apresentação do modo. Os itens ocultos recuperam a posição ao serem reativados. No painel, os itens passam para a linha seguinte conforme o espaço disponível e as linhas vazias desaparecem.

O halo por trás da temperatura-alvo segue a atividade comunicada pelo
termóstato selecionado. A cor de aquecimento ou arrefecimento desaparece quando
o termóstato fica em repouso ou deixa de comunicar a atividade. Durante um
Reforço, o indicador e a hora de fim permanecem visíveis mesmo em repouso.

Ative **Animar o fundo** em **Aspeto** para mostrar ondas lentas de
calor durante o aquecimento e flocos de neve em movimento durante o
arrefecimento. A animação está desativada por predefinição e respeita a
preferência do dispositivo por movimento reduzido. O halo de pausa mantém-se
âmbar e imóvel.

O botão **Controlos** abre por predefinição as opções Manual,
Reforço e Pausa. Em **Controlos e comportamento**, abra **Menu de controlos** e escolha os comandos a apresentar,
adicione scripts do Home Assistant e defina a respetiva ordem no menu. As
ações de script aceitam um nome, ícone, cor e confirmação opcional. Se apenas
uma ação estiver ativada, o botão correspondente substitui **Controlos**. Com
várias ações, **Controlos** abre o menu. A marca de água monocromática do Velair
está centrada na parte inferior do cartão. Ative **Abrir o painel do Velair a
partir do logótipo no rodapé** em **Aspeto** para usar o logótipo como
atalho para o painel. A opção está desativada por predefinição.

Manual, Reforço e Pausa abrem uma caixa de diálogo sobre o painel, mesmo
quando o cartão está num pop-up do Bubble Card. Num ecrã com pouca altura, os
campos podem ser percorridos dentro da caixa de diálogo e o título e os botões
mantêm-se visíveis. As listas pendentes abrem sobre o formulário e podem ser
percorridas separadamente.

O Reforço e a Pausa temporizada aceitam uma duração em horas ou minutos.
Escolha **Temperatura-alvo fixa** para introduzir um alvo ou **Ajuste relativo**
para aumentar ou diminuir a temperatura-alvo atual do equipamento. Num
termóstato com intervalo de temperaturas-alvo, o Reforço relativo desloca
os dois limites em conjunto.

Em **Pausa**, use **Enquanto pausado** para escolher o que acontece com o equipamento. **Desligar e permitir ajustes externos** desliga o equipamento uma única vez. Pode voltar a ligá-lo sem terminar a pausa. As duas opções de desligamento só estão disponíveis com **Controlo total** quando o cartão permite o modo **Desligado**.

Em **Controlos e comportamento**, use **Botões de temperatura (+ e −)** para escolher o comportamento dos botões neste cartão. Pode abrir o Reforço ou o Reforço rápido mesmo quando a ação Reforço está oculta no **Menu de controlos**. **Seguir a política do termóstato** é a predefinição. Em Automático, os botões seguem a política de [Ajustes externos](#external-adjustments-and-manual-adjustment). As políticas que permitem ajustes iniciam o controlo Manual. Com **Manter automático**, os botões atenuados indicam onde alterar a política.

Quando estiver disponível um novo reforço, **Abrir Reforço** abre o diálogo com a temperatura-alvo proposta, independentemente da política de ajustes externos. Escolha a duração e selecione **Aplicar**.

**Abrir Reforço rápido no cartão** mostra a temperatura proposta e a duração editável abaixo dos controlos do termóstato. Escolha como **Aplicar alterações**.

- **Manualmente** é a opção predefinida. Toque em **+** e **−** para ajustar a temperatura proposta e depois em **Aplicar** para confirmar ou **Descartar** para voltar à temperatura-alvo atual.
- **Automaticamente** envia uma única alteração, por predefinição seis segundos após o último ajuste. Em **Espera antes de aplicar (segundos)**, introduza um número inteiro igual ou superior a 3. Mantenha o painel do Home Assistant aberto até ao fim da contagem decrescente. A contagem para enquanto arrasta a barra deslizante ou edita um campo de duração. O círculo em **Aplicar** mostra o tempo restante. Toque em **Aplicar** para confirmar imediatamente ou em **Anular** para cancelar. Os dois botões continuam disponíveis com o painel minimizado. Toque na temperatura-alvo ou prima **Esc** para minimizar o painel sem interromper a contagem. A temperatura proposta continua visível com a hora de fim proposta ou **Manual ∞**. Toque no resumo para reabrir o painel sem reiniciar a contagem. Repor os dois valores originais também cancela a alteração pendente. Abrir o painel por si só nunca inicia um Reforço.

Enquanto o cartão estiver aberto, cada termóstato mantém a sua alteração pendente. Mudar de divisão ou abrir outro controlo mantém a contagem em curso. Ao chegar a zero, o Velair aplica a alteração ao termóstato original. Com confirmação manual, volte a esse termóstato para **Aplicar** ou **Descartar** a alteração. Se o termóstato entrar ou sair de um grupo de divisão ou se os membros do grupo mudarem, o cartão descarta a alteração pendente. Reordenar os mesmos membros preserva a alteração e a contagem.
Abrir **Controlos → Reforço** recupera a temperatura e o temporizador pendentes quando compatíveis. Fechar a janela mantém o ajuste rápido. Confirmar outra ação para esse termóstato substitui a alteração pendente.

Quando uma alteração automática é bem-sucedida, o painel aberto mostra brevemente **Aplicado** e minimiza-se, deixando o indicador ativo. Se já estiver minimizado, o indicador aparece diretamente. Se a alteração falhar, o painel abre para que possa ler a mensagem e escolher **Tentar novamente** ou **Anular**.

Em **Opções de duração**, **Apenas com temporizador** mantém a barra deslizante original. Escolha **Temporizador por predefinição, permitir ∞** ou **∞ por predefinição, permitir temporizador** para oferecer as duas opções. A primeira marca à direita indica a duração máxima. Arraste para além dela ou toque em **∞** para um ajuste manual por tempo indefinido. Durante a edição, toque novamente em **∞** para recuperar a duração anterior ou arraste de volta para um valor temporizado. O temporizador e a espera antes de aplicar são independentes.

**Manual ∞** mantém a temperatura ou o intervalo selecionado até retomar o controlo automático, mesmo com **Manter automático**. A política de ajustes externos do termóstato permanece inalterada. Toque no indicador para editar o ajuste ou no botão quadrado de paragem para retomar a programação atual. Com ∞ ativo, pode alternar diretamente entre um Reforço e um ajuste manual explícito de duração indefinida. Os outros ajustes manuais mantêm os controlos diretos habituais.

Com **Automaticamente** ou ∞ ativo, pode continuar a tocar em **+** e **−** durante um Reforço ativo. Alterar apenas a temperatura mantém a hora exata de fim. Se escolher outra duração, o novo intervalo começa quando o Velair aceitar a alteração. Por exemplo, se um Reforço terminar às 21:30, aumentar a temperatura às 21:15 mantém o fim às 21:30. Toque no botão quadrado de paragem para cancelar um Reforço ativo. Durante a edição, a linha temporal e **Fim do Reforço atual** continuam a mostrar o Reforço confirmado até o Velair aceitar a alteração.

Em **Apresentação**, **Sobreposição** mantém o comportamento anterior e cobre temporariamente as leituras e a linha temporal. Escolha **Expansível** para manter ambas visíveis. Toque na temperatura-alvo para abrir o Reforço rápido sem alterar o alvo. Toque novamente ou prima **Esc** para minimizar o painel. Se escolheu **Manualmente** e tem alterações por guardar, o cartão mantém o alvo atual acima de um botão **Pendente** com a temperatura proposta e a duração ou ∞. Ao alterar apenas a temperatura de um Reforço ativo, a duração corresponde ao tempo restante. Se a duração for inválida, aparece **Alterações pendentes**. Toque no botão para rever e aplicar ou descartar a alteração.

Com **Expansível** ou **Automaticamente**, introduza um número inteiro de 1 a 300 segundos em **Fechar após inatividade**. O valor predefinido é 10 segundos. Selecione **Nunca** para desativar o temporizador. Ao desmarcar **Nunca**, o valor volta a ser 10 segundos. A contagem decorre quando a proposta é válida e não há alterações pendentes. Fica em pausa enquanto escreve ou arrasta a barra deslizante. Mesmo com **Nunca**, o painel minimiza-se após uma alteração automática bem-sucedida. Fechar o painel mantém o Reforço aplicado em curso.

Defina a **Duração inicial** em horas e minutos para este cartão. Quando ∞ é a opção predefinida, **Duração predefinida do temporizador** define o tempo proposto ao voltar ao temporizador. Cada novo temporizador começa com a duração configurada. Por predefinição, é uma hora. O cartão mantém o valor inicial dentro dos limites sem o arredondar para um passo. Por exemplo, pode começar com 45 minutos e um passo de 10 minutos.

Defina o mínimo, o máximo e o passo da barra deslizante do Reforço rápido em minutos inteiros. Deixe o mínimo em branco para usar **Automático**. A barra deslizante começa no valor de um passo ou no máximo, se este for menor. Por predefinição, vai de 10 a 240 minutos em passos de 10. Ainda é possível introduzir uma duração de apenas 1 minuto. Cartões existentes com mínimo zero usam **Automático**.

Introduza um mínimo positivo para o aplicar tanto à barra deslizante como às durações introduzidas. Com mínimo de 5, passo de 10 e máximo de 32, as opções da barra deslizante são 5, 15, 25 e 32 minutos. Limites iguais fixam a duração e desativam os campos de duração inicial. Toque num dos números da duração para o selecionar e introduzir um valor exato, como **1 h 25 min**. Use **↑** e **↓** para ajustar o campo ativo em uma hora ou um minuto. **Seguinte** ou **Enter** passa das horas para os minutos. A duração introduzida pode ficar entre dois passos. Uma duração igual a zero ou fora dos limites impede tanto a aplicação manual como a automática.

Por exemplo, com uma temperatura-alvo de 21 °C e um passo de 0,5 °C, **+** propõe
21,5 °C. Se o termóstato usa um intervalo de 20 a 24 °C, o **+** junto do limite
inferior propõe um intervalo de 20,5 a 24 °C. Cada botão segue o passo e os
limites do termóstato. Para editar um Reforço em curso, use o indicador de
Reforço ativo. Use o botão quadrado no mesmo indicador para o terminar.

Selecione o nome ou a hora de fim de uma pausa ativa do cartão de uso diário para abrir a janela. O quadrado vermelho termina a pausa do próprio cartão ou devolve o controlo ao modo automático após um ajuste manual. Se outra pausa continuar ativa, o indicador permanece visível. O botão de paragem do cartão mantém as pausas de outras automações.

Em **Controlos e comportamento**, abra **Modo do termóstato** e escolha a **Apresentação do modo**.

- **Junto aos controlos** mantém o modo atual ao lado de **Controlos**. É a opção predefinida para cartões novos e existentes. Uma seta indica quando é possível abrir o seletor.
- **Como indicador** coloca o ícone do modo junto às leituras. Toque nele ou passe o ponteiro sobre ele para ver o modo e a atividade comunicada. Mova o ícone em **Disposição da informação**. O cartão memoriza a posição ao mudar de apresentação.
- **Oculto** remove o modo da vista principal. O cartão continua a indicar quando o termóstato está desligado, indisponível ou sob controlo externo.

Sem o seletor, o cartão centra o botão restante e omite a linha de controlos se não houver ações. Alterar a apresentação mantém as permissões. Selecione **Permissões de controlo** logo abaixo.

- **Apenas visualizar** (`everyday_mode_control: view`) mostra as leituras e o estado. O cartão não permite alterar a temperatura, mudar de modo, iniciar ou terminar um ajuste.
- **Apenas temperatura** (`everyday_mode_control: temperature`) permite alterar o alvo no modo atual com os botões de temperatura configurados, incluindo o Reforço rápido e ∞. A política de ajustes do termóstato continua em vigor. Com o termóstato desligado, toque num botão de temperatura bloqueado para obter ajuda. Num grupo de divisão, todos os membros devem estar ligados no mesmo modo. O cartão oculta as mudanças de modo, a Pausa e os scripts personalizados. Terminar um ajuste de temperatura devolve o controlo à programação, que pode mudar o modo.
- **Controlo total** (predefinição, `everyday_mode_control: change`) permite escolher **Modos permitidos por termóstato**. Desmarque os modos a excluir. Os termóstatos de um grupo de divisão partilham estas definições. Mudar de nível de permissão conserva as exclusões para quando voltar ao Controlo total.

Os cartões existentes com `everyday_mode_control: show` mantêm o comportamento anterior. **Só mostrar (versão anterior)** bloqueia mudanças de modo e novos Reforços, mas os ajustes diretos da temperatura podem continuar disponíveis. Selecione **Apenas visualizar** para os desativar também. Estas definições aplicam-se a este cartão. Os outros controlos do Home Assistant continuam independentes.

Com Controlo total, a mesma seleção vale para o Reforço e o atalho **+** e **−**. Quando há restrições, o Reforço precisa de um modo permitido. Se o modo atual estiver excluído, o cartão continua a mostrá-lo. Escolha um modo permitido na janela do Reforço. Se **Desligado** estiver excluído, a Pausa mantém o termóstato como está. Os scripts personalizados ficam ocultos em cartões com modos restritos, pois podem mudar de modo por conta própria. Terminar uma pausa ou um Reforço ou voltar ao modo Automático pode restaurar a programação ativa.

Com **Manter automático**, escolher outro modo no seletor principal do cartão
indica como aceder a **Ajuste manual** ou mudar a política do termóstato em
**Ajustes externos**. O seletor mantém o modo atual. Para mudar de modo
temporariamente com esta política, abra **Reforço** e escolha um modo suportado
e a duração. Com uma política que permite ajustes, escolher aquecimento ou
arrefecimento em Automático abre uma alteração temporária com o modo escolhido
no título e uma previsão de quando será retomada a programação. Num termóstato
de um grupo de divisão, os ajustes manuais usam os controlos do grupo e as
leituras pertencem ao termóstato selecionado.

A linha temporal mostra a programação efetiva de hoje. Uma mão num bloco dourado de cor uniforme identifica um ajuste manual. Um bloco às riscas com o ícone de pausa indica que a programação está em pausa. Uma alteração sem hora de fim começa no momento da ativação e continua após a meia-noite até à retoma da programação. O indicador **∞** e a legenda **Até ser retomado** distinguem esta alteração de uma temporizada. Selecione um bloco para ver quando a alteração começa e termina. Os blocos estreitos mantêm o ícone.

Abra **Programação** para ajustar a linha temporal e o próximo evento separadamente. Desative **Mostrar a hora atual** para ocultar a
linha da hora atual e a respetiva etiqueta. O marcador está ativo por predefinição. **Rótulos dos blocos
da linha temporal** oferece **Temperatura**, **Modo** e **Temperatura e modo**.
Quando mostra ambos, os blocos estreitos dão prioridade à temperatura-alvo.
Os blocos sem temperatura-alvo mostram a ação. Selecione um bloco para ver o
intervalo de tempo, a ação e, quando definidos, o modo HVAC e a temperatura-alvo. Se a temperatura não couber por inteiro, a etiqueta fica oculta. Selecione o bloco para ver o valor completo.

Em **Cores da linha temporal**, escolha **Por predefinição climática** ou
**Por temperatura** para o cartão. **Por predefinição climática** é a opção
dos cartões novos. Cada bloco usa a [cor da predefinição climática](linked-schedules.pt-pt.md#block-presets)
quando definida e as cores habituais do Velair nos restantes casos.
**Por temperatura** usa os intervalos do cartão. Os cartões com intervalos
já ativos continuam a usá-los. Voltar a **Por predefinição climática** mantém os intervalos guardados.

Em **Por temperatura**, abra **Intervalos de temperatura** para atribuir cores a até 12 intervalos no cartão. Cada
limite separa dois intervalos adjacentes. Uma temperatura-alvo igual ao limite
usa o intervalo inferior. Por exemplo, com um limite de 17 °C, 17 °C usa a
cor inferior e 17,5 °C usa a cor seguinte. **Adicionar intervalo** divide um
intervalo existente num novo limite. Ao remover um intervalo, pode ver o
intervalo resultante e a sua cor antes de confirmar. Escolha uma cor por
intervalo e veja o contorno e o preenchimento na amostra junto do seletor,
no tema ativo. Os blocos programados e de Reforço usam os mesmos intervalos de temperatura. Um par de temperaturas-alvo usa a cor de um intervalo quando ambos os valores estão nesse intervalo. O raio identifica o Reforço. Os ajustes manuais e as pausas mantêm as próprias cores.

O resumo do próximo evento mostra quando termina o ajuste temporário e o que
o Velair prevê aplicar nesse momento, quando é possível determinar o resultado.

<a id="styling-everyday-with-card-mod"></a>
#### Personalizar o cartão «Utilização diária» com card-mod

Pode alterar a tipografia e as cores de um único cartão «Utilização diária» sem mudar o tema do painel. Para usar estes exemplos, instale e carregue o [card-mod](https://github.com/thomasloven/lovelace-card-mod) no Home Assistant. O Velair funciona sem ele.

**Facilite a leitura no telemóvel.** Abra o editor de código do cartão. Se o cartão já existir, copie apenas a secção `card_mod`, com a mesma indentação de `view`. Para um cartão novo, substitua `climate.living_room` pelo identificador do seu termóstato.

```yaml
type: custom:velair-card
view: climate-everyday
entities:
  - climate.living_room
card_mod:
  style: |
    ha-card {
      --velair-everyday-reading-size: 1.125rem;
      --velair-everyday-target-size: clamp(28px, 10cqi, 42px);
      --velair-everyday-target-weight: 500;
    }
```

As leituras atuais ficam maiores e a fonte da temperatura-alvo fica mais fina. `10cqi` corresponde a 10% da largura interna do cartão. A função `clamp()` mantém o tamanho entre 28 e 42 pixels. Para um termóstato com duas temperaturas-alvo, experimente primeiro omitir `target-size` para manter a apresentação compacta do intervalo.

**Combine as cores com a paleta do painel.** Use uma cor fixa para cada atividade e deixe o Home Assistant escolher a cor das ações quando mudar de tema.

```yaml
card_mod:
  style: |
    ha-card {
      --velair-everyday-heat-color: #df7139;
      --velair-everyday-cool-color: #378bd5;
      --velair-everyday-accent-color: var(--primary-color);
    }
```

Para combinar os exemplos, cole as linhas das cores dentro do primeiro bloco `ha-card { ... }`. Use apenas uma chave `card_mod` por cartão. Adicione da mesma forma qualquer variável da tabela, terminando cada linha com um ponto e vírgula. Remova uma linha para repor o valor predefinido. Depois de alterar os tamanhos de texto ou as cores, verifique a coluna mais estreita do painel e os temas claro e escuro.

| Variável | O que altera |
| --- | --- |
| `--velair-everyday-name-size` | Tamanho da fonte do nome da divisão no título ou dos nomes no seletor de termóstatos |
| `--velair-everyday-name-weight` | Espessura da fonte desses nomes |
| `--velair-everyday-target-size` | Tamanho dos números da temperatura-alvo, incluindo os dois valores de um intervalo. A unidade acompanha esse tamanho |
| `--velair-everyday-target-weight` | Espessura da fonte da temperatura-alvo e da unidade |
| `--velair-everyday-target-color` | Cor normal da temperatura-alvo. A pré-visualização do Reforço rápido usa a cor do Reforço |
| `--velair-everyday-reading-size` | Tamanho das leituras atuais de temperatura e humidade e dos indicadores nas linhas de informação |
| `--velair-everyday-heat-color` | Halo de aquecimento, pontos de atividade e ícones de aquecimento e temperatura |
| `--velair-everyday-cool-color` | Halo de arrefecimento, pontos de atividade e ícones de arrefecimento e humidade |
| `--velair-everyday-boost-color` | Indicadores de Reforço, pré-visualização do Reforço rápido, barra deslizante, contagem decrescente e cor predefinida do Reforço na linha temporal |
| `--velair-everyday-accent-color` | Destaques das ações, como a tonalidade do botão **Aplicar** e o ícone do próximo evento |

Use medidas CSS como `18px` ou `1.125rem` para os tamanhos, números sem unidade como `400` ou `700` para a espessura das fontes e cores CSS ou variáveis do tema para as cores. O Velair mistura as cores dos halos e dos fundos dos botões com a cor da superfície do cartão. A linha temporal mantém as cores atribuídas por predefinição climática ou intervalo de temperatura.

<a id="climate-status-and-control-card"></a>
### Cartão de estado e controlo do termóstato

Escolha **Termóstato: vista técnica** no editor de cartões ou use `view: climate` para um cartão compacto dedicado a uma entidade `climate.*` gerida pelo Velair. Ele acompanha o tema ativo do Home Assistant utilizando a suas variáveis de cores e superfícies e adapta-se a layouts claros, escuros, móveis, de tablet e de computador.

O cartão combina temperatura, humidade, modo HVAC e `hvac_action` informados pelo aparelho com os dados atuais de controlo e execução do Velair. Ele reutiliza a mesma linha temporal diária efetiva, o ícone e a cor do perfil do separador Visão geral. Informações de modo, perfil, conforto, Room Assist e pré-condicionamento aparecem apenas quando estão configuradas e são relevantes. Um termóstato com execução externa mostra o fornecedor externo e o estado de publicação em vez de funções locais do Velair ou ações específicas do termóstato. A ação opcional de regresso pontual controla a residência e independe de quem controla o termóstato selecionado.

Para um membro de um grupo, o cartão mantém as leituras e o Conforto individuais do termostato e utiliza os controlos e a programação partilhados. Os controlos de temperatura respeitam os limites comuns do grupo. Uma terceira linha no cabeçalho mostra o ícone, o nome do grupo e o botão de informação abaixo do estado existente, sem alterar o alinhamento do ícone do modo. A ajuda explica as ações partilhadas e apresenta os membros. **Mostrar grupo** está ativado por predefinição (`climate_show_group: true`), independentemente da apresentação do nome do termostato. Desativá-lo apenas oculta estas informações. Um termostato sem grupo não mostra essa linha, mesmo com a opção ativada.

Os cartões de Vista geral, Linha temporal de hoje e Resumo de zonas mantêm um filtro individual limitado ao termostato escolhido. Selecionar um grupo inclui todos os seus membros.

```yaml
type: custom:velair-card
view: climate
selected_entity: climate.living_room
climate_name: Living room
climate_humidity_entity: sensor.living_room_humidity
climate_outdoor_temperature_entity: sensor.outdoor_temperature
climate_window_entities:
  - binary_sensor.living_room_window
  - binary_sensor.patio_door
climate_window_display: grouped
climate_room_assist_display: both
climate_preconditioning_display: both
climate_show_group: true
climate_show_control_mode: true
climate_show_target_control: true
climate_show_hvac_mode_control: true
climate_show_native_climate_link: true
climate_actions:
  - type: boost
  - type: pause
    placement: more
  - type: planned-return
    enabled: true
  - type: script
    name: Ventilate room
    script: script.ventilate_living_room
    icon: mdi:window-open-variant
    color: "#03a9f4"
    confirmation: true
    placement: auto
```

A área de controlo de climatização combina ações rápidas ordenadas com o seletor Automático/Manual, configurável separadamente, a utilizar o mesmo modelo de controlo de Visão geral. A área inferior reúne o modo HVAC, a temperatura-alvo atual quando o termóstato está ligado e um atalho para a janela nativa de climatização do Home Assistant. Cada modo HVAC publicado aparece com o seu ícone. Alterações diretas ficam apenas de leitura enquanto o Velair controla a programação ativa: selecione **Manual** primeiro, espere o ajuste manual ser confirmado e então use os controlos de temperatura e modo. Selecione **Automático** para retomar a programação. Reforços, pausas independentes e estados interrompidos ou indisponíveis bloqueiam a edição direta com uma explicação. A pausa interna que representa o próprio ajuste manual não bloqueia esses controlos. Zonas com execução externa mantêm o atalho nativo do Home Assistant; uma ação de regresso pontual ativada ainda pode abrir os controlos de saída da residência.

São suportadas temperaturas únicas e intervalos nativos compatíveis, incluindo intervalos em Aquecimento, Arrefecimento e Auto em entidades que só aceitam dois valores alvo. Alterações de intervalo enviam os dois limites juntos. O Velair usa `min_temp`, `max_temp` e `hvac_modes` publicados pela entidade de climatização. Ajustes de temperatura usam `target_temp_step` quando publicado. Se o atributo desaparecer, o Velair continua a utilizar o último incremento válido informado, mantendo válidas as temperaturas decimais existentes. Em seguida vem a alternativa manual por zona configurada em Definições e, por último, `1` quando nenhum incremento foi informado ou configurado. Ele não inventa modos HVAC.

Cartões criados antes da lista ordenada de ações usavam `climate_show_boost_action`, `climate_show_pause_action` e `climate_custom_actions`. O Velair continua a ler esses campos antigos, enquanto o editor visual grava `climate_actions` quando a lista de ações muda.

**Regresso pontual** é outra ação fornecida pelo Velair. Ela suporta as mesmas opções de visibilidade, nome oculto e posicionamento automático/no menu Mais que Reforço e Pausa. O editor lista primeiro as ações fornecidas: Reforço, Pausa e depois regresso pontual, incluindo ações ocultas. O regresso pontual usa um destaque violeta para diferenciá-lo da pausa. Abri-lo substitui a área inferior de controlo pelo formulário compacto de saída ou pela linha temporal e pelos controlos do episódio atual. Feche a área com seu X para voltar aos controlos do termóstato; fechá-la não cancela uma saída ativa. Edições de chegada não guardadas exigem confirmação antes de fechar, e uma ação pendente precisa de terminar primeiro. As definições e os efeitos da saída valem para toda a residência, não apenas para o termóstato selecionado.

As áreas de Reforço, Pausa e regresso pontual unem-se à borda e à superfície da barra de ferramentas, como os controlos normais do termóstato. Ações diretas que usam apenas ícones mantêm a largura compacta e o ícone centrado; abrir uma área adiciona espaço para o seu ícone de fechar.

Cartões existentes mantêm essa ação oculta, exceto se for ativada explicitamente. Cartões criados pelo seletor de cartões do Home Assistant a incluem ativada na lista inicial de ações; isso também se aplica ao mudar a visualização desse novo cartão para `climate`. Um cartão YAML sem a ação `planned-return` a mantém oculta. Ative-a no editor visual ou adicione a ação mostrada acima.

O editor mantém as ações fornecidas na sua secção fixa e oferece controlos de ordenação para ações personalizadas. Abrir o editor não reordena a lista de ações guardada no painel.

Por predefinição, a humidade atual e seu atalho de histórico usam os atributos da entidade de climatização selecionada. Defina `climate_humidity_entity` para utilizar o valor atual e o histórico nativo do Home Assistant de um sensor de humidade dedicado. O Velair não deduz essa relação, pois as integrações do Home Assistant não a publicam de forma consistente.

A temperatura exterior e as entidades de janelas são contexto opcional do painel. O Velair não as descobre, gere ou automatiza por meio desse cartão. Os estados de janelas são apenas informativos, inclusive quando uma automação separada ou o [blueprint de janelas](blueprints/pause-zone-for-open-windows.pt-pt.md) do Velair usa essas entidades. Defina `climate_window_display` como `grouped` ou `individual`; o editor visual oferece caixas de seleção separadas para a leitura externa e as janelas e não mostra nenhuma dessas secções até que uma entidade seja selecionada. Todo o título Estado atual recolhe o painel quando ele está expandido. Suas leituras e contexto compactos usam marcadores que quebram linha, em vez de deslocação horizontal, para que todos os sensores ativados continuem visíveis em larguras estreitas. Uma avaliação de conforto disponível usa uma linha descritiva separada abaixo do título recolhido, com a condição, uma observação contextual de conforto, ícone e destaque do estado. O editor também pode mostrar leituras derivadas de conforto ativadas nessa linha recolhida; caso contrário, esses valores ficam na linha expandida. A linha de conforto é omitida quando a avaliação está indisponível. O controlo de expansão permanece fixo enquanto os marcadores usam quantas linhas compactas a largura disponível exigir. Esse estado de apresentação é mantido apenas durante a sessão ativa do cartão. Estado atual começa recolhido por predefinição. O editor visual pode fazê-lo começar expandido; alterar esse valor predefinido não impede recolher ou expandir manualmente durante o uso.

O editor visual segue a mesma ordem de cima para baixo do cartão. Ele pode ocultar separadamente a barra de estado, o nome do termóstato, o estado de funcionamento, controlos e ações individuais do termóstato, temperatura atual, humidade, leitura externa, janelas, conforto, leituras opcionais de conforto recolhidas, linha temporal, Room Assist e pré-condicionamento. O nome do termóstato também pode ser substituído por um rótulo independente e local do cartão, inclusive vazio, e restaurado para o nome amigável atual da entidade. Se todos os itens de Estado atual forem desativados, seu contentor inteiro é omitido. Valores de visibilidade ausentes são considerados visíveis para que cartões existentes mantenham a sua apresentação. Cada leitura visível de temperatura atual ou humidade inclui um atalho compacto para o histórico nativo do Home Assistant da fonte configurada; o atalho é omitido junto com sua leitura. Cada categoria de configuração pode ser recolhida, e ações individuais de scripts personalizados ficam recolhidas até precisarem de edição, tornando o editor prático em ecrãs estreitas. Selecionar outro script atualiza o nome do atalho a partir da entidade do script; depois ele pode ser personalizado novamente. O atalho do Velair no cabeçalho está sempre presente para identificar o cartão e oferecer um caminho consistente de volta à integração. Toda ação direta pode ocultar o seu nome visível e virar um botão do tamanho de um ícone; o seu rótulo acessível e o nome completo no menu Mais são preservados.

As ações rápidas partilham a linha superior da área de controlo com o seletor Automático/Manual. Elas ficam em um grupo independente alinhado à extremidade oposta da mesma linha em qualquer largura de cartão. Se seus rótulos ultrapassarem o espaço disponível, cada rótulo completo mantém a sua largura natural e o grupo rola horizontalmente, sem quebrar linha nem cortar texto. Abrir Reforço ou Pausa substitui a área normal do termóstato no mesmo lugar; Cancelar ou pressionar novamente a ação selecionada volta aos controlos normais. A barra de deslocação nativa permanece oculta. Quando há ações fora do ecrã, controlos direcionais ocupam espaços fixos externos e ficam visíveis apenas enquanto houver mais ações escondidas, sem cobrir nem redimensionar a linha de ações; quando todas cabem, esses espaços são removidos por completo. A mesma linha aceita deslizar com toque e arrastar com rato ou caneta sem executar a ação usada para iniciar o arrasto. Ações de scripts confirmam brevemente a execução aceita ou a falha no próprio botão, e uma ação de Reforço ou Pausa aberta mostra um ícone de fechar.

O cabeçalho do termóstato usa a atividade atual como principal indicação visual e reúne a atividade, a origem da execução e o modo HVAC abaixo do nome. Uma assinatura compacta do Velair permanece disponível como atalho para o painel principal, mantendo o nome do projeto e o autor em duas linhas em qualquer largura de cartão.

As secções de linha temporal e Room Assist reutilizam os gráficos correspondentes do Velair, incluindo deslocação horizontal em ecrãs estreitas. Defina `climate_room_assist_display` como `text`, `chart` ou `both` para escolher se aparece a explicação breve de execução, o gráfico de temperatura ou ambos. O estado do Room Assist sempre permanece junto ao título, enquanto a explicação usa uma segunda linha quando ativada. Apenas visualizações com gráfico podem ser recolhidas; o modo apenas texto permanece visível e não tem um controlo de expansão enganoso.

`climate_preconditioning_display` segue o mesmo modelo `text`, `chart` ou `both`. A preparação de regresso aceita é identificada separadamente da antecipação semanal, com estado do ambiente, início estimado, alvo de chegada e motivo relevante. Esses detalhes descrevem o regresso guardado e a intenção atual de controlo; não confirmam a operação física. Controlos embutidos de Regresso pontual mostram apenas o ponto de preparação elegível do equipamento selecionado, sem etiquetas de preparação; sua legenda mostra nome e início estimado. Sem ponto atual disponível, uma explicação breve de estado/motivo substitui a linha do tempo. A chegada guardada continua editável e o cancelamento disponível; essas ações ainda afetam o regresso da casa inteira. A linha do tempo mede tempo até a chegada, não progresso térmico. Seu título mantém visível o estado programado ou ativo, e a segunda linha opcional identifica a temperatura-alvo e o início calculado. O modo apenas gráfico mantém apenas esse estado acima da pré-visualização expansível. Ambas as secções gráficas começam recolhidas, exceto se configuradas de outra forma, e a opção de estado inicial aparece no editor visual apenas quando um gráfico é selecionado. O título da linha temporal, o perfil ativo e o modo ativo mantêm as suas próprias opções de visibilidade; os marcadores de modo e perfil usam uma altura reduzida específica do cartão. O estado de expansão manual permanece local à sessão ativa do cartão.

Reforço abre um formulário no cartão para uma temperatura-alvo absoluta ou intervalo e as opções suportadas pelo termóstato: duração, modo HVAC, ventilação, predefinição, oscilação, oscilação horizontal e humidade. Em **Pausa**, escolha uma duração definida ou indefinida e uma [ação de pausa de zona](#velairpause_zone). Pode manter o equipamento como está, mantê-lo desligado ou desligá-lo uma única vez e permitir ajustes externos. O cartão não expõe `pause_id`, reservado para identificar motivos de pausa pertencentes a automações. Quando uma pausa pode ter outro responsável ou motivo, o cartão abre o Velair em vez de limpar motivos implicitamente. O controlo manual pode voltar ao automático pelo cartão. Essas ações locais nunca aparecem em zonas com execução externa. Reforço e Pausa/Retomar podem ser ocultados separadamente e movidos na mesma lista ordenada de ações que os atalhos de scripts. O seu comportamento, rótulos, ícones e formulários são fornecidos pelo Velair e não podem ser personalizados.

A lista de ações também pode conter entidades `script.*` do Home Assistant selecionadas pelo utilizador. Cada atalho tem um nome local ao cartão, ícone MDI, cor e confirmação opcional. O Velair armazena apenas essas definições de apresentação no cartão Lovelace e executa a entidade selecionada por `script.turn_on`; o script, as suas permissões e as suas ações continuam sob responsabilidade do Home Assistant. O cartão não aceita JavaScript arbitrário, templates, dados de serviços nem sequências de ações incorporadas. Por isso, atalhos de scripts precisam de funcionar sem campos de entrada obrigatórios; defina os valores necessários no script do Home Assistant ou forneça valores predefinidos nele. Cada ação pode utilizar `placement: auto` ou `placement: more`. Ações automáticas usam as três primeiras posições diretas disponíveis e passam para **Mais** quando essas posições estão ocupadas. Ações atribuídas a `more` sempre ficam nesse menu, independentemente da sua posição na lista ordenada. O limite de três posições é fixo, não uma configuração extra de exibição. **Mais** é omitido quando não contém ações; **Abrir Velair** permanece como item final fixo e não faz o menu aparecer sozinho. Atalhos de scripts continuam disponíveis em zonas com execução externa, pois são ações independentes do Home Assistant, enquanto ações exclusivas do Velair mantêm as suas restrições normais de controlo e disponibilidade.

A linha fina no topo indica o estado de funcionamento, não o progresso. Aquecimento e pré-aquecimento usam um destaque quente; arrefecimento, um destaque frio; desumidificação e ventilação permanecem estáveis; o estado ocioso é uma versão atenuada do modo ativo; desligado é neutro; e indisponível usa um tratamento de erro interrompido. O movimento é uma indicação breve de mudança de estado e é desativado quando a redução de movimento é solicitada. O modo HVAC `off` tem prioridade sobre uma atividade `idle` desatualizada, de modo que o cartão mostra **Desligado** com um ícone de energia; ocioso com um modo ativo ainda selecionado usa um ícone neutro de termóstato e não se parece com uma pausa do Velair.

Cartões Lovelace por zona também podem limitar os termóstatos exibidos. Isso é apenas um filtro de exibição do painel; não altera as programações armazenadas nem o comportamento do agendador. Cartões globais como `overview-status` e `active-setup` não mostram seleção de termóstato nem opções de dia da semana no editor, pois não estão associados a um termóstato ou editor de programação específico.

Adicione `view: active-setup` independentemente do cartão de estado do agendador. Use o editor visual ou `active_setup_controls` para escolher se Configuração ativa pode alterar `modes`, `profiles` ou `both`:

```yaml
type: custom:velair-card
view: active-setup
active_setup_controls: profiles
```

A opção tem `both` por predefinição, e todas as variantes mostram **Base** e **Exceções**, com a identidade real de Modo/Perfil/Predefinição da base e grupos de exceções com suas quantidades de ambientes. Base e tipo partilham uma pequena linha de contexto acima do nome; nomes longos quebram a linha em telemóveis e cartões estreitos. A base também mostra quantas zonas incluídas ainda a herdam; exceções são excluídas, assim como zonas que usam Predefinição fora do escopo do Perfil. Bases Predefinição incluem todas as zonas geridas. Isso é cobertura da seleção, não atividade dos dispositivos. A secção **Distribuição da casa** abaixo do resumo começa recolhida. Selecione o rótulo para mostrar barra e legenda juntas; selecione novamente ou pressione Escape para recolher, mantendo o cabeçalho. A barra cobre todas as zonas geridas, com rótulo informando o total. A legenda compacta usa cores dos Perfis, ícones menores e uma coluna de contagem alinhada à direita. Contagens de exceções correspondem à lista, inclusive zonas fora da base. Zonas não cobertas e sem exceções formam um segmento Predefinição neutro. O total da casa é separado do denominador de cobertura da base. Sem zonas geridas, não há barra. Perfis de base são identificados na legenda expandida sem lista separada de componentes do Modo. Layouts largos dão mais espaço às exceções, e cartões estreitos mantêm o resumo empilhado.

Selecione qualquer ponto da linha de uma exceção para expandir seus ambientes abaixo, mantendo todas as exceções visíveis. Selecione novamente ou pressione Escape para recolher; cabeçalho e contagem mantêm a posição enquanto o conteúdo cresce para baixo. Abrir outro grupo fecha o anterior. Nomes de ambientes não aparecem no resumo compacto, e listas longas têm rolagem interna na área expandida. Esse detalhe é apenas de leitura em todas as variantes; Configuração ativa não tem menu separado de edição por zona. O controlo apenas de Perfis mantém a ação de programações Predefinição. Selecionar um Perfil diretamente substitui todos os Perfis ativos anteriores e muda o Modo para Manual. Zonas que deixam de ser cobertas voltam às programações Predefinição em vez de manter a configuração do Modo anterior. Use um Modo para ativar juntos vários Perfis sem sobreposição como base. O ícone compacto de camadas aplica um Perfil apenas às suas zonas configuradas como exceções, preservando as outras seleções. Consulte [base e exceções por zona](climate-profiles.pt-pt.md#a-base-with-independent-zone-exceptions).

```yaml
type: custom:velair-card
view: preconditioning
entities:
  - climate.living_room
  - climate.bedroom
zone_order:
  - climate.bedroom
  - climate.living_room
```

Se `entities` for omitido, os cartões por zona mostram todos os termóstatos geridos pelo Velair.

Para `view: sensors`, o editor do cartão pode ocultar o interruptor de ativação, o seletor de sensor da divisão, a zona morta do Room Assist, o delta máximo de assistência, o atraso de atualização ou a secção de estado em tempo real, permitindo um cartão apenas de exibição ou mais compacto.

Para `view: comfort`, o editor do cartão pode limitar a exibição a termóstatos selecionados e ocultar separadamente a secção de configuração e os gráficos de temperatura, humidade ou CO2. São apenas escolhas de exibição no painel; não alteram definições de conforto, sensores monitorizados, limites, eventos nem entidades geradas no Home Assistant.

```yaml
type: custom:velair-card
view: comfort
entities:
  - climate.living_room
show_comfort_configuration: false
show_comfort_temperature: true
show_comfort_humidity: false
show_comfort_co2: true
```

<a id="create-a-daily-schedule"></a>
## Criar uma programação diária

Ao entrar em **Programações**, o Velair abre o dia da semana atual no horário local. A sua seleção é mantida ao alternar entre termóstatos, programações Predefinição e de perfis ou dados atualizados do backend.

1. Selecione o termóstato que deseja configurar.
2. Escolha uma **Organização dos dias** e selecione um dia ou grupo de dias.
3. Use **Programação própria** para blocos independentes ou selecione um modelo com **Apenas horários** ou **Horários e definições**. Para blocos independentes, continue abaixo.
4. Adicione um bloco.
5. Escolha o horário de início.
6. Escolha um modo HVAC ou deixe `Manter o modo atual`.
7. Insira uma temperatura-alvo ou intervalo, ou selecione opções de climatização sem temperatura-alvo.
8. Guarde.

Em Configurações adicionais, um **Predefinição do Velair** pode fornecer a configuração de climatização do bloco mantendo o seu horário independente. Dias associados seguem o âmbito de ligação escolhido para o modelo. Consulte [as regras completas](linked-schedules.pt-pt.md) e [exemplos práticos para a residência](linked-schedule-examples.pt-pt.md) antes de escolher entre copiar e associar.

Após selecionar explicitamente um modo HVAC diferente de desligado, use o botão compacto de termómetro na célula Temperatura-alvo para desativar sua entrada de temperatura. O campo cinzento mostra então um traço, e o bloco chama apenas o serviço `climate.set_hvac_mode` do Home Assistant sem enviar uma temperatura única ou intervalo. Isso é útil para modos como `auto`, nos quais a integração ou o aparelho pode retomar sua própria programação, mas está disponível para todo modo HVAC diferente de desligado informado pela entidade. Use o mesmo botão para reativar o campo; o Velair restaura a temperatura-alvo anterior do rascunho, que precisa de ser válida antes de guardar a programação. Blocos existentes mantêm o seu comportamento atual de temperatura-alvo.

Blocos apenas de modo não executam pré-condicionamento nem Room Assist, pois o Velair não tem uma temperatura-alvo a atingir ou ajustar. Definições opcionais de climatização também ficam indisponíveis nesses blocos, para que a ação persistida seja uma única mudança inequívoca de modo HVAC. Fornecedores externos de programações precisam declarar suporte explícito a essa ação; o Velair nunca a converte num bloco de temperatura.

Para programar uma predefinição ou outra opção de climatização sem temperatura-alvo, escolha a opção nos controlos adicionais do bloco e desative o campo de temperatura-alvo. O bloco pode combinar predefinição, ventilação, oscilação, oscilação horizontal e humidade-alvo. Ele chama apenas os serviços de climatização correspondentes do Home Assistant; não envia `climate.set_temperature`, não altera o modo HVAC nem liga um termóstato desligado. Um bloco precisa conter pelo menos uma opção suportada. Alterações feitas diretamente nessas opções entre eventos programados não são restauradas imediatamente pelo Velair. Blocos apenas de opções não executam pré-condicionamento nem Room Assist. Quando um bloco tem vários controlos, o Home Assistant recebe chamadas de serviços separadas em sequência. Se uma chamada posterior falhar, controlos anteriores já podem ter mudado; o Velair informa a falha de entrega.

Quando um modelo ou perfil é aplicado a outro termóstato, o Velair mantém as opções suportadas por esse termóstato. Se não restar nenhuma opção num bloco apenas de opções, a programação de destino é rejeitada em vez de armazenar uma ação vazia.

O Velair usa os funções da entidade de climatização selecionada ao editar uma programação. Modos não suportados não são oferecidos, e as temperaturas ficam limitadas ao intervalo da entidade.

Em um bloco de temperatura, `Manter o modo atual` envia a temperatura-alvo e as opções de climatização selecionadas sem pedir outro modo enquanto o termóstato está ligado. Se estiver desligado, o Velair o inicia no primeiro modo suportado compatível com a temperatura-alvo. Um bloco com Manter pode ser guardado quando o termóstato declara ao menos um modo diferente de desligado compatível com o tipo de temperatura-alvo; isso não garante que o modo em uso será compatível quando o bloco executar. Se o modo em uso não aceitar a temperatura-alvo, a entrega falha sem mudar para outro modo. Algumas integrações só declaram suporte a uma temperatura única após iniciar um modo; por isso, o Velair inicia o modo compatível antes de enviar a temperatura e deixa o serviço do Home Assistant informar eventuais falhas específicas do aparelho. Intervalos nativos continuam a exigir suporte explícito a intervalos, e o Velair nunca converte uma temperatura única em intervalo nem um intervalo em temperatura única.

Escolha **Apenas temperatura** no seletor de modo do bloco para atualizar a temperatura-alvo sem pedir ao Velair para ligar o equipamento ou mudar o modo HVAC. Um equipamento desligado permanece desligado quando sua integração aceita alvos enquanto desligado; um equipamento ligado mantém seu modo real. É uma opção separada: **Manter modo atual**, modos explícitos e programações guardadas mantêm seu comportamento. Blocos apenas de temperatura não podem incluir opções extras como predefinições, pois esses comandos podem mudar o estado operacional.

Essa escolha vale durante todo o bloco ativo, incluindo mudanças manuais de modo HVAC, inicialização, retomada e recuperação de envio. Mudar apenas o modo HVAC não inicia um Ajuste manual; mudar a temperatura continua seguindo a política configurada de mudanças externas. Room Assist e preparação antecipada não funcionam enquanto esse equipamento está desligado. Podem retomar após uma ativação externa, utilizando o modo compatível atual. Um Reforço explícito continua sendo uma solicitação separada que pode ligar o equipamento.

O suporte depende da integração de climatização. Algumas ocultam ou rejeitam alvos enquanto desligadas, ou ligam internamente ao recebê-los. O Velair não envia mudança de modo ou comando para ligar como alternativa num bloco apenas de temperatura. Uma atualização falha é informada; o Velair não liga brevemente o dispositivo para ajustar o alvo. Intervalos nativas exigem a capacidade de intervalo correspondente. Provedores externos de programação precisam oferecer suporte explícito a essa política.

O editor mantém as opções de climatização selecionadas visíveis numa linha compacta. Para um bloco com essas opções, abra o seu controlo de opções para ver o que será enviado: temperatura-alvo, se houver, como o modo HVAC é tratado e as opções selecionadas. A explicação também esclarece que uma temperatura única não é convertida em intervalo. Isso funciona em programações, perfis e modelos. O editor avisa, sem impedir guardar, se um bloco anterior no mesmo dia seleciona um modo que talvez não aceite o tipo de temperatura-alvo. Quando nenhum modo explícito anterior ou bloco de desligamento determina o modo, ele usa o modo atual do termóstato para essa indicação. O modo pode mudar antes da execução do bloco; portanto, o aviso é condicional.

Blocos de temperatura contêm uma temperatura-alvo única ou um intervalo completo com limites inferior e superior. O editor usa os funções publicados pela entidade de climatização e configura novos blocos `heat_cool` com um intervalo por predefinição, quando suportada. Um intervalo aparece, por exemplo, como `20–24 °C`. O Velair nunca inventa um intervalo a partir de uma temperatura única e rejeita temperaturas-alvo incompletas, invertidas ou incompatíveis antes de enviar um comando.

Entidades que só suportam intervalos usam ambos os limites nos modos anunciados `heat`, `cool`, `auto` ou `heat_cool`. O editor conserva os valores ao alternar entre modos compatíveis, **Manter o modo atual** e **Apenas temperatura**. Os limites podem ser iguais. Em entidades com ambos os formatos, o formato segue a política por modo configurada em Definições. Em entidades apenas de intervalo, Seco e Apenas ventilador continuam a ser blocos só de modo, sem temperatura. Nas entidades mistas, a política determina o formato; a integração pode ainda rejeitar uma operação não suportada.

Numa entidade apenas de intervalo, Manter inicia um equipamento desligado no primeiro modo compatível anunciado; não contorna um modo em execução incompatível mudando-o. Em entidades mistas, um bloco Manter com intervalo conserva a preferência por `heat_cool` quando desligado. Apenas temperatura pode enviar os dois limites com o equipamento desligado quando este anuncia intervalos e um modo de climatização compatível, sem o ligar nem alterar o modo. Uma entidade conhecida como apenas de intervalo não aceita um alvo único, mesmo desligada.

O editor usa **Alvo inferior** e **Alvo superior**: são os dois valores aceites pela integração. O Velair não presume que Auto tenha a banda automática de aquecimento/arrefecimento de `heat_cool`. As mesmas verificações aplicam-se a Perfis, predefinições, Reforço e modelos copiados ou ligados. Modelos e Predefinições usam os formatos dos seus destinos possíveis; cada destino real é validado ao aplicar. Se o Reforço não tiver limites atuais utilizáveis, preenche ambos antes de aplicar.

Room Assist e Pré-condicionamento adaptativo suportam faixas nativas `heat_cool` e faixas fixas de Aquecimento ou Arrefecimento com um alvo de referência selecionado em **Definições → Dispositivos de climatização e grupos**. Sem essa seleção, o par nominal em modo fixo é aplicado no horário programado, sem deslocamento do Room Assist, início antecipado ou aprendizagem térmica; Regresso planeado o aplica na chegada. Faixas Auto mantêm essa limitação.

Quando o termóstato selecionado expõe controlos extras, o editor do bloco também os mostra. Por exemplo, um aparelho de ar condicionado pode oferecer ventilação, predefinição, oscilação, oscilação horizontal ou humidade. O Velair só armazena e envia opções suportadas pelo termóstato selecionado; opções não suportadas são omitidas em vez de enviadas sem validação.

Se um bloco usa `Desligado`, os campos de temperatura-alvo não são usados, pois o bloco desliga a entidade de climatização.

**Organização dos dias e edição de vários dias**

A programação Predefinição de cada equipamento e cada programação de equipamento dentro de um Perfil lembra sua própria **Organização dos dias**. Escolha **Dias individuais**, **Dias úteis / Fim de semana** ou **Todos os dias** antes de selecionar uma aba de dia. Programações existentes começam com Dias individuais.

Todas as organizações mantêm as mesmas sete células na ordem semanal configurada. Dias individuais seleciona uma célula. Dias úteis / Fim de semana seleciona segunda a sexta juntas ou sábado e domingo juntos, conforme o dia clicado. Com domingo primeiro, selecionar sábado também seleciona domingo na outra extremidade. Todos os dias seleciona cada célula, independentemente da clicada. Células selecionadas adjacentes se conectam visualmente; as separadas mantêm a posição. Clicar numa célula do grupo já selecionado preserva o rascunho.

Selecionar uma divisão preserva os blocos existentes. Guarde a seleção com a programação Predefinição ou use **Guardar perfil** para um Perfil. Cada zona pode usar uma divisão diferente. Modelos diários continuam sendo listas diárias de blocos.

Quando os dias selecionados têm definições guardadas idênticas, edite diretamente sua programação comum. Se diferem, **Programações diferentes** permite examinar as programações e escolher explicitamente uma base. Dias com blocos e associações idênticos partilham uma alternativa, com os rótulos dos dias visíveis. Cada alternativa usa barras compactas da Visão geral, com rótulos de alvo e modo dentro dos segmentos coloridos e sem lista permanente de blocos abaixo. O ícone de informações abre a programação completa, incluindo horários, definições e referências, por rato, foco ou toque. Examinar as informações não seleciona a alternativa. Clique ou toque numa alternativa para selecioná-la como base; fundo e borda identificam a única configuração selecionada. Use setas, Espaço ou Enter pelo teclado. As alternativas permanecem disponíveis para escolher outra base antes de guardar. Com **Todos os dias** ou **Dias úteis / Fim de semana**, selecione uma alternativa e guarde-a primeiro para o grupo: sete dias, cinco dias úteis ou dois dias de fim de semana. Selecionar e pressionar **Guardar** aplica diretamente, sem outra confirmação de substituição. O editor comum abre apenas após guardar com sucesso; depois, o utilizador pode mudar a programação compartilhada. Uma falha preserva seleção e comparação para tentar novamente. Alternativas vazias mostram **Sem blocos próprios**, sem repetir a contagem zero. A ajuda explica que aplicá-las remove blocos próprios dos dias selecionados; um dia vazio não é um comando de desligamento e a continuidade semanal pode continuar valendo. O layout cabe em larguras móveis.

Escolher uma base não guardada nada. **Guardar** fica desabilitado até selecionar uma base e aparece abaixo do conteúdo, à direita. Um resumo ao lado identifica o dia de origem escolhido e os dias que receberão a programação. Guardar substitui os dias do grupo pela configuração escolhida, sem mudar outros dias. Temperaturas visualmente iguais não significam definições idênticas quando associações com modelos ou referências a predefinições diferem. Quando alternativas parecem iguais por terem definições efetivas correspondentes, rótulos compactos de dependência identificam modelo e escopo do associação, nomes de predefinições ou configuração independente. Detalhes completos das referências continuam disponíveis pelo ícone de informações.

Adicionar, remover ou mover blocos, aplicar um modelo, mudar o escopo do associação e desvincular afetam todos os dias selecionados ao guardar. Outros dias não mudam. **Guardar como modelo** guardada uma lista diária reutilizável. Copiar para outros equipamentos usa os mesmos dias selecionados e mantém a organização dos dias do destino. Para clonar entre dias, volte a Dias individuais.

A linha do tempo agrupada mostra os blocos comuns em edição, sem seletor separado de prévia de dia nem segmento herdado específico de um dia. Dias individuais continua mostrando continuidade do dia anterior. A continuidade semanal do agendador não muda e blocos herdados nunca são copiados para os guardados. Limites do equipamento são validados para cada dia afetado antes de guardar o conjunto completo.

A organização dos dias sobrevive a reinicializações do Home Assistant e exportações portáteis. Exportações antigas sem organização são importadas com Dias individuais. Referências anteriores a organizações personalizadas também abrem como Dias individuais, preservando todos os blocos e associações de cada dia.

<a id="target-format-by-climate-and-mode"></a>
## Formato do alvo por equipamento e modo

O Home Assistant anuncia temperaturas únicas e intervalos, mas não uma tabela de compatibilidade por modo HVAC. Em **Definições → Equipamentos geridos**, cada equipamento com ambos os formatos tem **Modos com dois valores alvo**. O resumo mostra os modos selecionados; abre a lista para selecionar ou desmarcar cada um. Só são oferecidos modos anunciados pelo equipamento, excluindo Desligado. Aquecimento/Arrefecimento é selecionado inicialmente quando disponível; os outros não são selecionados automaticamente. A seleção vazia é válida. Equipamentos com um só formato usam-no sem seletor. A ajuda explica os limites; as alterações passam pela revisão de incompatibilidades antes de serem aplicadas.

Esta definição descreve como enviar alvos, não prova que o equipamento físico aceite ou use os dois valores. A integração pode rejeitar ou ignorar um parâmetro. O Velair comunica incompatibilidades conhecidas antes de guardar e erros de entrega recebidos. Não existe teste automático do dispositivo nem sondagem por mudança de modo.

Para modos com dois alvos, **Alvo de referência** aparece em Aquecimento e Arrefecimento, inclusive em dispositivos que só suportam faixas. Selecione **Alvo inferior** ou **Alvo superior** conforme o valor usado pelo dispositivo nesse modo. **Não configurado** mantém a entrega da programação, mas desativa Room Assist e Pré-condicionamento adaptativo para essa faixa de modo fixo. Configure uma vez por dispositivo e modo; os dois recursos compartilham a seleção armazenada no backend, incluída em exportação e importação. Alterá-la encerra assistência e observações de aprendizagem obsoletas, sem mudar temperaturas da programação ou formato do alvo.

O Room Assist calcula a histerese de modo fixo ao redor do limite selecionado e desloca os dois alvos juntos, preservando a separação dentro dos limites físicos. O pré-condicionamento prevê e aprende a partir desse limite na direção do modo e antecipa o par original completo. `heat_cool` mantém o controlo de faixa existente sem esse seletor. Faixas `auto` continuam sem suporte para esses recursos.

**Predefinição**, cada zona de **Perfis**, **Reforço** e os controlos de climatização usam esta política para mostrar um ou dois campos num modo explícito. Alternar modos mantém rascunhos temporários separados para cada formato. Regressar a um formato repõe os valores escritos nessa edição; é preciso completar valores em falta. O Velair não inventa intervalos nem converte dois limites num único alvo. Estes rascunhos alternativos não são guardados nem recuperados após atualizar a página.

**Manter o modo atual** e **Apenas temperatura** não indicam modo explícito. Se o equipamento puder usar ambos os formatos nos seus modos, escolhe o formato em Configurações adicionais do bloco. O modo real volta a ser validado na execução. Apenas temperatura não ativa nem muda o modo HVAC.

<a id="formats-in-templates-and-presets"></a>
### Formatos em Modelos e Predefinições

Num modo explícito, o Velair considera os equipamentos geridos que o anunciam:

- Se todos usam temperatura única, aparece um campo.
- Se todos usam dois valores alvo, aparecem dois campos.
- Se existem ambos os formatos, a primeira ação em Configurações adicionais alterna entre **Usar dois valores alvo** e **Usar uma temperatura**. Novos blocos começam com uma temperatura, exceto Aquecimento/Arrefecimento, que começa com duas.
- Sem equipamentos compatíveis ou com capacidades incertas, a escolha mantém-se disponível em vez de se presumir concordância.

Manter e Apenas temperatura combinam os modos efetivos possíveis. Aquecimento/Arrefecimento também permite alternar quando os destinos usam formatos diferentes. A ação usa o botão de definições existente em computador e telemóvel, sem acrescentar uma coluna junto das temperaturas. Valores de predefinições ligadas são só de leitura até desvincular.

Modelos e Predefinições existentes conservam os valores guardados quando mudam as definições dos dispositivos. Um formato agora incompatível é identificado com uma ação explícita de correção; abrir o editor não converte nem remove valores. Atribuir recursos e copiar programações valida o formato de cada destino.

<a id="reviewing-changes-to-the-mode-policy"></a>
### Rever alterações à política de modos

Mudar a seleção mostra primeiro as programações afetadas em Predefinição, todos os Perfis e utilizações de Modelos ou Predefinições partilhados. As correções aplicam-se localmente ao dia e equipamento afetados em Predefinição ou no respetivo Perfil. Introduz os alvos em falta; o Velair não escolhe temperaturas substitutas. Se uma correção ativa do Room Assist for incompatível com o novo formato, a revisão explica que guardar a termina automaticamente. As definições de Room Assist mantêm-se para modos compatíveis. Outros objetivos temporários incompatíveis têm de ser corrigidos ou terminados antes de aplicar.

A revisão agrupa os dias em Predefinição ou no respetivo Perfil. Após **Verificar alterações**, grupos e dias ficam recolhidos para facilitar a leitura das contagens. Abre um dia para editar os blocos; só um editor de dia fica aberto de cada vez. Listas grandes são paginadas. **Próximo item a rever** leva à próxima correção, mesmo noutra página. Recolher uma secção ou mudar de página mantém os valores introduzidos. Antes da primeira revisão só existe Verificar alterações, além de Cancelar. Depois, **Guardar** substitui Verificar alterações: completa os valores e guarda. O Velair valida correções e impedimentos atuais no backend e só guarda se essa validação tiver sucesso; não precisas de uma segunda verificação separada. Erros de validação, ligação ou armazenamento mantêm os valores.

Adicionar ou remover um modo de dois valores durante a edição volta a Verificar alterações e esconde Guardar até rever a nova seleção. Os rascunhos de temperatura mantêm-se, incluindo alternativas únicas/de intervalo quando regressas a um formato anterior. Só se corrigem os blocos afetados pela seleção atual; blocos agora compatíveis mantêm as referências originais.

Não há seletor do âmbito da correção. Corrigir um bloco com Predefinição cria valores locais nesse bloco. Corrigir um dia ligado a Modelo remove a ligação desse dia; os restantes blocos mantêm os valores existentes e referências não afetadas a Predefinições. Outros dias mantêm as ligações. A revisão mostra a consequência antes de guardar. Modelos, Predefinições e outros destinos não mudam: cada dia afetado precisa das suas próprias correções completas. Futuras alterações ao recurso original deixam de atualizar o dia ou blocos desvinculados.

A configuração atual mantém-se até ser possível guardar em conjunto a política e as correções. Uma edição concorrente exige nova revisão. Uma falha de armazenamento mantém a configuração anterior. Se um equipamento deixar de anunciar um modo guardado, o Velair conserva e comunica a definição em vez de a apagar. O Room Assist só termina depois de guardar com sucesso, sem restaurar o alvo antigo. O Velair aplica então o alvo nominal atual da programação; falhas de entrega usam a recuperação normal. Se guardar falhar, a correção e configuração anteriores mantêm-se.

Selecionar dois valores alvo para Aquecimento, Arrefecimento ou Auto não ativa Room Assist nem Pré-condicionamento adaptativo nesses modos. A assistência térmica de intervalos continua limitada a Aquecimento/Arrefecimento; o Regresso planeado aplica o alvo nominal na chegada.


<a id="repairing-saved-temperatures"></a>
## Correção de temperaturas guardadas

Se o intervalo permitido mudar, selecione **Ver em Diagnóstico** em Programações. [Problemas de programação](diagnostics.pt-pt.md) mostra a origem de cada temperatura-alvo guardada e o intervalo aceite pelo termóstato. Mesmo depois de guardar as alterações com êxito, pode continuar a ver quantos blocos precisam de correção noutros locais.

Na programação de Predefinição, corrija o dia ou grupo de dias selecionado. Num Perfil, corrija todos os blocos afetados desse Perfil antes de guardar. As predefinições partilhadas têm de ser compatíveis com todos os termóstatos que as utilizam. Os controladores externos recebem uma semana inteira, pelo que toda a semana tem de ser válida antes da publicação. No arranque, o Velair ignora as temperaturas-alvo locais fora do intervalo e não as envia.

<a id="timeline-editing"></a>
## Edição da linha temporal

A linha temporal é uma representação visual de 24 horas do dia selecionado.

- Arraste um bloco para mudar o seu horário de início.
- Arraste a borda de um bloco para ajustar o intervalo entre blocos adjacentes.
- Use a lista de blocos para valores exatos de horário, modo e temperatura.

<a id="preconditioning"></a>
## Pré-condicionamento

Para ausências detetadas por ocupação com chegadas semanais ou pontuais pré-configuradas, consulte [Regresso planeado](planned-return.pt-pt.md). Configure a rotina no separador Regresso planeado e use o seu estado em tempo real para consultar fontes individuais e alterar chegadas pontuais sem editar a semana guardada. **Planear regresso** pode aguardar a saída confirmada com um horário pontual mesmo quando a rotina semanal automática está desativada. Sem fontes de ocupação guardadas, o início explícito aplica imediatamente a configuração de ausência; a preparação normal e a chegada guardada continuam a funcionar.

Escolha [Restaurar configuração anterior](planned-return.pt-pt.md#restore-previous-setup) como destino do regresso para preparar as divisões com base nas programações em uso antes da saída, incluindo as exceções por divisão. A opção **Predefinição** desativa os Perfis ativos e usa a programação predefinida de cada divisão. Nos dois casos, as pausas e os reforços temporizados nas divisões mantêm as horas de fim originais.

O pré-condicionamento permite que o Velair comece a aplicar uma temperatura de conforto programada antes do horário visível do bloco para um termóstato gerido.

Quando ativado para um termóstato no separador Pré-condicionamento, o horário do bloco representa o momento em que se deseja atingir o conforto. O Velair pode aplicar a temperatura-alvo antes, utilizando a sua previsão adaptativa, mantendo o horário-alvo original visível nos próximos eventos.

Se o Velair recalcula quando já está dentro da janela de pré-condicionamento, aplica a temperatura-alvo imediatamente se a temperatura atual ainda precisar de aquecimento ou arrefecimento.

O separador Pré-condicionamento lista os termóstatos geridos na ordem configurada em Definições. Para cada termóstato, ela permite:

- ativar ou desativar o pré-condicionamento;
- definir uma antecedência máxima de até 1440 minutos;
- definir os parâmetros do modelo adaptativo e a diferença mínima de temperatura;
- consultar separadamente a aprendizagem de aquecimento e arrefecimento;
- restaurar os parâmetros de ajuste aos valores predefinidos;
- redefinir a aprendizagem de uma direção sem afetar a outra.

A configuração é agrupada em horários e limites, modelo de aprendizagem, histórico e contexto externo opcional. Quando o contexto externo é desativado, seu seletor de sensor também é desativado. Termóstatos indisponíveis não podem ativar o pré-condicionamento, e o separador explica o motivo.

Cada controlo de ajuste inclui uma ajuda contextual compacta. Passe o ponteiro do rato, dê foco ou toque no ícone de informação para ver como aumentar, diminuir ou ativar essa configuração afeta o pré-condicionamento.

O pré-condicionamento é adaptativo. O Velair prevê cada evento futuro a partir da diferença atual de temperatura, primeiro com um modelo inicial local e depois com histórico local semelhante, quando há observações completas suficientes. As previsões históricas aprendem o potencial térmico por grau, permitindo ajustar pequenas mudanças passadas de temperatura a diferenças futuras maiores e mudanças passadas grandes a diferenças menores. Observações mais semelhantes e mais recentes têm maior influência.

O Velair não antecipa blocos `Desligado`. Se a temperatura atual já estiver suficientemente próxima da temperatura-alvo, ele mantém o horário normal do bloco.

Para intervalos nativos `heat_cool`, o Velair usa o limite inferior quando a divisão precisa de aquecimento e o superior quando precisa de arrefecimento. O intervalo completo continua a ser aplicado antecipadamente, e a aprendizagem regista qual limite orientou a sessão.

Exemplos detalhados de configuração, aquecimento, arrefecimento, sensor exterior, automação e Lovelace estão em [Pré-condicionamento adaptativo](adaptive-preconditioning.pt-pt.md).

Antes de um início antecipado, o Velair acompanha mudanças relevantes de temperatura nos termóstatos geridos com pré-condicionamento ativado. Por predefinição, usa `current_temperature` do próprio termóstato. Se a assistência por sensor da divisão estiver ativada, o Velair usa o sensor selecionado como temperatura efetiva da divisão nas decisões de pré-condicionamento e na aprendizagem. Quando a temperatura muda o suficiente para afetar a diferença atual, o Velair agrupa mudanças rápidas e recalcula localmente a próxima ação do agendador. Painéis abertos também agrupam mudanças relevantes de temperatura interna ou da temperatura exterior configurada em uma única atualização, sem consultas contínuas. Se o início antecipado do mesmo evento visível mudar, a sua linha recebe um destaque breve para tornar o ajuste perceptível sem janela ou notificação global.

<a id="room-assist"></a>
## Room Assist

O separador Room Assist lista os termóstatos geridos na ordem configurada em Definições. Para cada um, permite configurar a assistência por sensor da divisão.

O sensor de temperatura da divisão selecionado é útil para válvulas termostáticas ou termóstatos cujo sensor embutido fica muito próximo de um radiador, saída de ar ou outra fonte local de calor. Selecionar um sensor por si só não altera o controlo do Velair. Ele torna-se a temperatura efetiva da divisão apenas quando a assistência por sensor é ativada, pois o Velair também ajusta a temperatura-alvo do termóstato para que o atuador continue aquecendo ou resfriando em direção à leitura do sensor separado da divisão.

Exemplos detalhados de aquecimento, arrefecimento, automação e Lovelace estão em [Room Assist](room-assist.pt-pt.md).

A assistência por sensor da divisão é uma opção avançada que exige um sensor de temperatura na divisão, mas não exige pré-condicionamento adaptativo. Para um bloco de modo fixo `heat` ou `cool` com zona morta diferente de zero, o Velair trata os limites inferior e superior da zona morta como limites de comutação. Ele mantém uma fase de execução até o sensor separado atingir a borda oposta e então inverte: aquecimento fixo começa de forma segura em direção ao limite inferior e arrefecimento fixo em direção ao superior. O delta máximo de assistência limita a correção com sinal a partir da borda ativa. Uma zona morta de `0` preserva a correção anterior com sinal em torno da temperatura-alvo central. Temperaturas únicas em `auto` e `heat_cool` mantêm esse comportamento neutro, e intervalos nativos `heat_cool` mantêm a sua banda estável de manutenção; assim, o Velair não força uma unidade automática a alternar ativamente entre aquecimento e arrefecimento. A zona morta tem predefinição de `0.3 °C` ou `1 °F`, aceita incrementos de `0.1` grau de `0` até `5 °C` ou `9 °F` e é aplicada imediatamente ao guardar. O delta máximo de assistência tem predefinição de `2 °C` ou `4 °F` e pode ser configurado em incrementos de `0.1` grau até `10 °C` ou `18 °F`. A temperatura-alvo ou intervalo visível da programação permanece inalterada, e continuam a aplicar-se o alinhamento ao incremento de temperatura, a proteção programada e os limites físicos do termóstato. A fase existe apenas na execução atual e recomeça após mudança de bloco, temperatura-alvo ou modo, limpeza do Room Assist ou recarga da integração. O Room Assist comum atua pela temperatura solicitada e não pode ignorar o firmware do dispositivo. Use um bloco `Off` para uma paragem programada ou ative o Desligamento do equipamento para solicitar Desligado explicitamente no limite de retirada existente.

Os ajustes do Room Assist ficam em **Quando solicitar e retirar**, **Resposta do termóstato**, **Proteção e atualizações** e **Desligamento do equipamento**, com resumos dos valores guardados. Os controlos normais guardam imediatamente. **Entender e experimentar** abre um rascunho separado e um ciclo ilustrativo limitado de Aquecimento/Arrefecimento usando os mesmos cálculos. Nada é enviado ou guardado antes de **Aplicar alterações**; o exemplo não prevê o tempo físico de aquecimento ou arrefecimento. Veja [o exemplo guiado](room-assist.pt-pt.md#understand-and-try) para comparação, herança, atraso efetivo e referências de faixas fixas compatíveis.

O [Desligamento do equipamento](room-assist.pt-pt.md#equipment-shutdown) opcional reutiliza os mesmos limites de histerese para enviar `off` ao terminar a procura e repor o modo Aquecimento/Arrefecimento e a temperatura-alvo atualmente programados quando ela voltar. Vem desativado por predefinição e os seus tempos mínimos ligado/desligado são zero segundos. Requer zona morta positiva, referência externa válida, bloco explícito Aquecimento/Arrefecimento e suporte declarado a Desligado. O gráfico separa a ação solicitada e a proteção pendente do [Controlo do fornecimento](shared-climate-supply.pt-pt.md#equipment-shutdown), cujas esperas ocorrem juntas sem acrescentar um segundo ciclo térmico.

O Velair segue a unidade de temperatura configurada no Home Assistant. Não há uma configuração separada de Celsius ou Fahrenheit. Definições mostra essa unidade do Home Assistant como valor apenas de leitura para verificar o comportamento ativo; altere-a nas definições do sistema de unidades do Home Assistant. Novas programações, modelos integrados, limites de conforto, limites do Room Assist e valores predefinidos do pré-condicionamento adaptativo são fisicamente equivalentes nas duas unidades. Leituras de sensores de temperatura separados são convertidas antes de compará-las com a temperatura-alvo do termóstato.

O Velair armazena valores térmicos sem conversão, na unidade registada com os seus dados. Se o Home Assistant mudar de unidade, o Velair interrompe a programação e as gravações térmicas, cria uma notificação persistente e oferece uma migração explícita da unidade armazenada para a unidade atual do Home Assistant em Definições. Continue apenas quando todos os valores armazenados ainda usarem a unidade de origem exibida; valores já na unidade de destino seriam convertidos incorretamente. Programações, modelos, temperaturas-alvo de substituições temporárias ativas e anteriores, limites de conforto, valores do Room Assist, definições, taxas e observações de aprendizagem do pré-condicionamento adaptativo migram atomicamente.

A atualização única de dados publicados do Velair que usavam apenas Celsius é diferente. Se o Home Assistant já usa Fahrenheit, o Velair assume que os dados antigos estão em Celsius sem perguntar, mantém o agendador interrompido e orienta o utilizador a **Redefinir Velair**. A redefinição descarta a configuração antiga e cria atomicamente novos valores predefinidos Fahrenheit. Após essa atualização, mudanças futuras de unidade no Home Assistant usam a conversão explícita completa descrita acima e preservam os dados.

Exportações atuais do modelo portátil v33 preservam os valores sem conversão e declaram a sua unidade. Versões anteriores do Velair não conseguem importar exportações v33; use uma versão com suporte a v33 para restaurá-las. Ficheiros antigos suportados, incluindo v4, v5, v8 e v9, continuam a poder ser importados. Importações convertem os dados térmicos selecionados quando a unidade do ficheiro difere da unidade atual do Home Assistant. Ficheiros antigos sem unidade são tratados como Celsius, pois todas as versões publicadas do Velair que os produziram armazenavam valores em Celsius. A exportação continua disponível enquanto a programação está interrompida por uma atualização de unidade, permitindo guardar uma cópia de referência antes da redefinição e importá-la depois.

Se um termóstato estava indisponível durante a migração ou importação, o Velair verifica os seus limites e o seu incremento efetivo de temperatura. Um `target_temp_step` válido publicado pelo Home Assistant tem prioridade sobre o último incremento informado e depois sobre a alternativa manual por zona. O painel avisa quando uma temperatura-alvo armazenada já não é compatível, para que seja editada antes de depender dessa programação.

O comportamento completo de atualização, migração, cópia de segurança e recuperação está em [Unidades de temperatura e migração](temperature-units.pt-pt.md).

Quando a assistência por sensor da divisão está ativada, o gráfico em tempo real separa **Divisão**, **Alvo**, **Equipamento** e **Alvo enviado** em indicadores compactos ligados verticalmente às respetivas posições de temperatura. Expanda um indicador para ver detalhes. **Normal** mostra o pedido atual, o próximo limiar efetivo e qualquer extra de preparação; **Detalhado** acrescenta o desvio da divisão, o ajuste total e o extra já incluído nesse total. As legendas ficam nas linhas das medições quando há espaço e por baixo delas caso contrário. Uma seta contínua representa procura, enquanto uma seta tracejada aponta para a retoma durante a espera; nenhuma representa uma tendência medida do sensor nem atividade física do equipamento.

Uma faixa fina com trama acima do eixo mostra a banda nominal de controlo, com a legenda por baixo. Os limiares efetivos de travagem permanecem separados. Um intervalo nativo `heat_cool` recebe trama apenas nas margens externas do Room Assist. Para um intervalo fixo de Aquecimento ou Arrefecimento, a faixa com trama envolve o alvo de referência selecionado. Marcadores separados em forma de parênteses retos mostram os intervalos completos nominal e aplicado; **Detalhado** mede o deslocamento comum com sinal quando não é zero. Com zona morta zero não se desenha uma área com trama e a legenda mostra zero. Ocultar `show_room_assist_deadband` oculta a definição, a faixa e a legenda.

O gráfico mostra o pedido uma única vez no indicador de estado e o limiar de paragem ou retoma junto à seta. **Explicação** abre um contexto conciso abaixo do gráfico sem repetir essas legendas ou as leituras de temperatura; **Dados técnicos** reúne alvos do equipamento, limites de controlo e origem e horários na mesma área. Só uma vista de detalhes fica aberta de cada vez. Selecione novamente o seu botão ou prima Escape para a fechar; estes controlos de apresentação não alteram o pedido.

Etapas coincidentes de cálculo, pedido e aplicação partilham um único valor, preservando todas as legendas das etapas; valores diferentes, indícios da referência do intervalo e limites de preparação continuam distintos. As leituras mantêm-se no gráfico, e os grupos de extra de preparação ou proteção aparecem apenas quando são relevantes.

A procura desconhecida permanece desconhecida. Os valores provêm do Home Assistant e do estado de execução do Velair, sem um novo histórico. Sem um bloco de temperatura gerido ativo, o separador mostra um estado de espera. Um sensor selecionado com a assistência desligada permanece guardado e aparece como inativo.

A assistência por sensor da divisão funciona por eventos. O Velair não consulta temperaturas periodicamente. Ele acompanha apenas o sensor da divisão e a entidade de climatização configurados enquanto a assistência está ativa, agrupa mudanças com o atraso de atualização por termóstato, alinha temperaturas-alvo temporárias ao incremento efetivo publicado, informado anteriormente ou configurado, ignora movimentos menores que esse incremento e restaura a temperatura-alvo real da programação quando o agendador é pausado ou uma zona é pausada, um reforço começa, o bloco desliga, o sensor deixa de ser utilizável ou o recurso é desativado. Limpar esse estado de execução também limpa qualquer fase de histerese de modo fixo. Se o pré-condicionamento adaptativo já iniciou um bloco futuro antecipadamente, a assistência acompanha essa temperatura-alvo futura até o horário de conforto programado, em vez de voltar ao bloco anterior.

Quando o pré-condicionamento está desativado para um termóstato, o Velair não regista listeners de temperatura de pré-condicionamento, não agenda callbacks de recálculo, não inicia sessões de aprendizagem nem guarda novas observações para ele. Amostras aprendidas anteriormente são preservadas e podem ser reutilizadas se o pré-condicionamento for reativado.

O Velair também mantém um histórico local compacto de aprendizagem das tentativas de pré-condicionamento. Ele abre uma sessão de aprendizagem na execução ao aplicar uma temperatura de conforto antecipada e armazena uma observação compacta quando o termóstato atinge o limite da temperatura-alvo ou quando chega o horário de conforto. Sessões interrompidas por reforços, pausas, interrupções do agendador ou alterações de programação são descartadas.

O separador Pré-condicionamento mostra o estado de aprendizagem local por termóstato. Aquecimento e arrefecimento são acompanhados separadamente, e uma direção não suportada pela entidade aparece como indisponível. Quando o Velair tem observações completas suficientes para uma direção suportada, pode utilizar histórico local semelhante em vez do modelo inicial.

Cada direção suportada tem um cartão compacto de estado mostrando se a aprendizagem está pronta, qual origem de modelo está ativa e as contagens de amostras completas, parciais e inválidas.

O separador também oferece uma ação de redefinir a aprendizagem para cada direção suportada. Isso recalibra aquecimento ou arrefecimento do zero de forma independente, mantendo programações, definições de pré-condicionamento e o histórico de aprendizagem da outra direção.

**Restaurar as definições padrão** coloca a zero os deslocamentos de aquecimento e arrefecimento e repõe os restantes parâmetros de pré-condicionamento do termóstato. O estado de ativação e as definições do sensor da divisão mantêm-se inalterados. O Velair apaga os dados de aprendizagem apenas dos modos cujo deslocamento muda. Por exemplo, com um deslocamento de +2 °C no aquecimento e de 0 °C no arrefecimento, só são apagadas as amostras de aquecimento.

Uma tentativa incompleta pode antecipar um arranque futuro. Nos dias mais amenos pode ser necessária uma margem menor, mantendo a proteção nos dias mais difíceis. O Velair avalia o conforto à hora programada separadamente da amostra usada na aprendizagem. [Exemplos](adaptive-preconditioning.pt-pt.md#partial-and-invalid-observations).

O Velair mantém históricos compactos separados de aquecimento e arrefecimento para que o uso sazonal numa direção não elimine a aprendizagem da outra.

Todas as definições e cálculos de pré-condicionamento são executados localmente no Home Assistant. O Velair não envia histórico de climatização nem dados de programação a serviços externos.

Detalhes voltados a programadores sobre estados de aprendizagem local, saída da API e regras de previsão estão em [Funcionamento interno do pré-condicionamento adaptativo](../developer/adaptive-preconditioning.md).

As definições do Room Assist estão agrupadas em **Quando solicitar e retirar**, **Resposta do termóstato** e **Proteção e atualizações**, com resumos dos valores guardados. Os controlos normais continuam a guardar as alterações imediatamente. **Entender e experimentar** abre um rascunho separado e um ciclo ilustrativo limitado de Aquecimento/Arrefecimento com os mesmos cálculos de controlo. Nada é enviado ou guardado até **Aplicar alterações**; o exemplo não prevê o tempo físico de aquecimento/arrefecimento. Consulte [o exemplo guiado](room-assist.pt-pt.md#understand-and-try) para saber mais sobre a comparação, a herança, o atraso efetivo de atualização e as referências suportadas de intervalos fixos.


<a id="environmental-comfort"></a>
## Conforto ambiental

O separador Conforto lista os termóstatos geridos na ordem configurada em Definições. Para cada um, pode monitorizar temperatura da divisão, humidade e CO2. Também pode mostrar leituras opcionais de ponto de orvalho, humidade absoluta e Humidex, calculadas localmente a partir da temperatura e humidade efetivas ou fornecidas por um sensor existente do Home Assistant.

Conforto apenas monitoriza. Não altera blocos de programação, temperaturas-alvo, modos de ventilação, predefinições nem pausas. Em vez disso, o Velair descreve a divisão com condições compreensíveis como `Frio e húmido`, mantém a qualidade do ar por CO2 separada, indica se as leituras estão completas e emite eventos de automação quando essa avaliação muda.

A temperatura pode utilizar um sensor dedicado de Conforto, o sensor de temperatura da divisão do Room Assist quando configurado ou `current_temperature` da própria entidade de climatização. A humidade pode utilizar um sensor selecionado ou `current_humidity` da entidade quando disponível. CO2 só é avaliado quando um sensor de CO2 é selecionado.

O modelo predefinido de conforto simples usa um intervalo retangular único de temperatura e humidade. O modo guiado transforma uma referência de humidade no ponto médio em uma curva psicrométrica que depende da temperatura. O modelo personalizado com variação por temperatura permite limites de humidade diferentes nas extremidades mais fria e mais quente; o Velair interpola o intervalo efetivo e mostra a sua área-alvo inclinada sem afirmar que ela represente conforto universal. Zonas existentes permanecem no modelo simples até que ele seja alterado explicitamente.

Essas leituras adicionais estão desativadas por predefinição e são apenas informativas: não alteram classificações de conforto nem o comportamento da climatização. Quando Conforto está desativado para um termóstato, o Velair não regista listeners dos seus sensores de conforto. Quando ativado, acompanha apenas os sensores selecionados relevantes e a entidade de climatização. Não há consultas contínuas.

Conforto também pode comparar a divisão com sensores explícitos de temperatura exterior e, opcionalmente, humidade externa. O bloco **Indoor vs outdoor** (interior e exterior) mostra a diferença de temperatura, a humidade absoluta interna e externa e a humidade relativa que o ar externo teria à temperatura interna. Quando o backend identifica uma direção útil ou um conflito, o Velair mostra uma única mensagem cautelosa sobre ventilação; nunca trata a comparação como um comando. A configuração fica dentro do painel recolhido de Conforto, e desativar a comparação preserva os IDs dos sensores selecionados. Os controlos de **Ventilation guidance** (orientação de ventilação) por termóstato permitem exigir diferenças maiores ou menores de temperatura, humidade projetada e conteúdo de humidade do ar antes de a mensagem aparecer; as margens cautelosas originais continuam como predefinição.

Exemplos detalhados de configuração, aquecimento, arrefecimento, CO2, automação e privacidade estão em [Conforto ambiental](comfort.pt-pt.md).

<a id="templates"></a>
## Modelos

Modelos são conjuntos diários reutilizáveis de blocos. Suas definições podem ser manuais ou utilizar predefinições partilhadas do Velair. O separador Modelos também contém a biblioteca de predefinições climáticas; uma predefinição do Velair partilha definições de climatização sem partilhar horários dos blocos.

O separador Modelos permite:

- criar um modelo;
- renomear um modelo;
- editar seus blocos;
- aplicar um modelo a termóstatos e dias da semana selecionados;
- eliminar modelos que não tenham dias associados.

Em Programações, selecione um modelo como origem de um dia para associar seus horários ou a configuração completa. Copiar um modelo continua a ser uma operação separada.

O separador Programações também pode guardar o dia atual como um novo modelo.

Ao copiar ou associar um modelo a um termóstato, o Velair valida modos HVAC, tipos de temperatura-alvo, limites de temperatura e restrições do fornecedor. Temperaturas fora do intervalo e modos incompatíveis são rejeitados. Definições manuais são adaptadas aos incrementos de temperatura suportados; valores de predefinições partilhadas são adaptados a cada destino sem alterar a biblioteca. Definições opcionais não suportadas são filtradas, desde que o bloco ainda tenha uma ação válida.

Copiar blocos cria horários independentes do modelo, mas mantém referências ativas às predefinições. Ligações de **Apenas horários** partilham horários com atribuições independentes de climatização. Ligações de **Horários e definições** partilham o modelo completo, com controlos apenas de leitura no destino. Alterações no modelo validam todos os dias associados, incluindo perfis inativos. A edição preserva a posição do modelo na biblioteca.

Consulte [Predefinições de blocos e modelos associados](linked-schedules.pt-pt.md) para todas as regras e [Exemplos práticos](linked-schedule-examples.pt-pt.md) para definições completas, alternativas para novos blocos, conversões de ligação, contagens de uso e resolução de problemas.

Modelos podem incluir todas as definições opcionais disponíveis nos termóstatos geridos. Isso torna um modelo útil em instalações com aparelhos diferentes. Ao aplicá-lo a um termóstato específico, o Velair mantém apenas as opções que ele suporta. Por exemplo, um modelo pode conter `fan_mode: quiet` para um aparelho de ar condicionado, mas esse campo é removido automaticamente ao aplicar o mesmo modelo a uma válvula termostática que não oferece modos de ventilação.

<a id="climate-profiles"></a>
## Perfis de climatização

Os perfis climáticos alternam várias zonas entre planos semanais coordenados sem substituir as suas programações predefinidas. Cada perfil pode atribuir uma programação semanal alternativa a uma zona, colocá-la em pausa ou manter a programação predefinida. Zonas omitidas de um perfil continuam a utilizar as suas programações predefinidas. Em **Pausa**, escolha **Desligar e permitir ajustes externos** para desligar o equipamento apenas quando a zona passar a seguir esse comportamento. Pode então usar o equipamento sem sair do Perfil. Consulte [Perfis climáticos](climate-profiles.pt-pt.md) para conhecer todas as opções de pausa.

Um modo pode ativar vários perfis juntos quando as suas zonas configuradas não se sobrepõem. A ativação direta substitui o conjunto ativo por um único perfil e seleciona Manual. Zonas cobertas pelo conjunto ativo anterior, mas não por esse perfil, voltam às programações Predefinição. A ativação aplica os blocos ativos no horário atual, incluindo blocos iniciados em dias anteriores, e cancela reforços nas zonas afetadas. Pausas globais e por zona mantêm prioridade.

A barra lateral usa **Programações** como área completa de planeamento. Escolha **Programações padrão** para editar o plano semanal normal ou **Programações de perfil** para criar um perfil e configurar um termóstato por vez com **Programação padrão**, **Cronograma de perfil** ou **Pausa**. Ambas as origens expõem a mesma linha temporal, opções de blocos, modelos e ferramentas de clonagem, mas mantêm seus comportamentos próprios ao guardar: um dia Predefinição é guardado diretamente, enquanto os metadados e o comportamento dos termóstatos de um perfil são guardados atomicamente como um único perfil. Um perfil ainda pode ser ativado diretamente na sua linha. O separador separado **Modos** combina perfis em definições reutilizáveis e não duplica o seu editor de programações. Enquanto o Velair processa as zonas afetadas, uma barra global de operação mostra a zona atual, a contagem processada e o resultado final de sucesso ou erro parcial nos separadores do painel. No Lovelace, ela aparece apenas no cartão Configuração ativa, onde são feitas as ativações de modos e perfis. Processado significa que Home Assistant e Velair terminaram de tratar aquela zona, inclusive quando uma pausa ou sobreposição dispensa um comando de climatização. Não significa que a divisão já atingiu a sua temperatura-alvo. Resultados bem-sucedidos desaparecem automaticamente após um breve período de confirmação. Resultados parciais e falhas continuam visíveis até serem dispensados. Automações do Home Assistant podem ativar um perfil por `velair.activate_profile` ou selecionar um valor configurável da entidade nativa `select.velair_mode` do Velair.

Consulte [Perfis de climatização](climate-profiles.pt-pt.md) para detalhes de configuração, automação, reinício, interações e portabilidade.

<a id="external-schedule-execution"></a>
## Execução externa de programações

Normalmente, o Velair armazena o plano semanal de uma zona e o executa pela entidade `climate.*` do Home Assistant. Quando **Definições → Sistemas externos** deteta um controlador compatível, uma zona elegível pode delegar a execução a esse sistema. O Velair então publica a semana efetiva completa selecionada por Predefinição, um perfil ou um modo. A zona precisa de ter primeiro uma programação efetiva guardada com ao menos um bloco de temperatura; caso contrário, o Velair mantém a execução local e explica o pré-requisito em Definições.

Uma zona gerida externamente fica limitada à programação. O Velair não envia ações diretas de climatização para reforço, pausa ou retoma, ajuste manual, Room Assist ou pré-condicionamento adaptativo. O comportamento **Pausa** de perfis fica indisponível, enquanto **Programação padrão** e **Cronograma de perfil** selecionam a semana publicada. Limites específicos do controlador aparecem uma vez por sistema em uso em Definições e também são aplicados ao editar programações Predefinição e de perfis compatíveis. Quando um controlador exige um ponto implícito de continuidade à meia-noite, o editor o inclui na contagem visível de pontos de mudança do dia.

Visão geral informa apenas os estados de publicação — publicando, publicado ou falha — após uma tentativa na execução atual do Home Assistant. Publicado significa que a integração externa aceiteu a chamada de serviço; não confirma que o controlador físico aplicou a programação. A zona mantém a sua atividade normal de programação e próximo evento, enquanto um indicador compacto **Externo** mostra o controlador e o estado de publicação. O Velair não consulta periodicamente, não lê o resultado de volta nem tenta novamente de forma automática. Consulte [Execução externa de programações](external-systems.pt-pt.md) para sistemas suportados, limites, transferência de controlo e estado atual de validação.

<a id="clone-schedules"></a>
## Clonar programações

Abaixo do editor, o Velair pode clonar o dia atual:

- para outros dias da semana no mesmo termóstato;
- para o mesmo dia da semana em outros termóstatos geridos.

Para clonagem entre dias, **Seg–Sex**, **Fim de semana**, **Todos os dias** e **Limpar seleção** oferecem seleção rápida dos destinos, mantendo os dias individuais disponíveis. Esses atalhos só alteram os destinos selecionados; **Clonar** continua a ser uma ação explícita, e o dia de origem nunca é incluído.

As ações de clonagem salvam primeiro alterações pendentes quando necessário. Elas copiam a configuração de origem, incluindo modelo, tipo de ligação, atribuições de apenas horários e referências de predefinições. Clonar um dia independente remove a ligação do destino naquele dia; outros dias mantêm seus ligações. Destinos incompatíveis rejeitam a clonagem sem alterar nenhum destino selecionado. Use **Desvincular** após clonar quando o novo dia precisar deixar de acompanhar seu modelo.

<a id="pause-stop-and-resume"></a>
## Pausar, interromper e retomar

O Velair tem controlos globais do agendador:

- **Pausa** suspende a execução automática de programações por uma duração em minutos.
- **Parar** suspende a execução automática de programações indefinidamente.
- **Retomar** devolve o agendador ao modo automático.

Quando uma pausa temporária está ativa, Visão geral mostra o tempo restante e o progresso.
Ao terminar a pausa, o Velair aplica o bloco em vigor nesse momento a cada
zona sob controlo automático. As pausas independentes por zona mantêm-se ativas.

Durações de pausa e reforço são informadas em minutos. A interface de serviços do Home Assistant aceita valores até 10 080 minutos, equivalentes a sete dias.

Uma pausa de zona aplica-se a uma entidade de climatização gerida ou ao respetivo [grupo de divisão](room-groups.pt-pt.md). As outras zonas continuam a seguir as suas programações. Em **Visão geral**, consulte a área abaixo de **Automático / Manual** ou selecione o bloco de pausa às riscas na linha temporal de hoje.

A **Visão geral** e os cartões **Termóstato: vista técnica** e **Termóstato: utilização diária** mostram como a pausa afeta o termóstato. Quando há vários motivos ativos, **Manter desligado** tem prioridade sobre **Ajustes externos permitidos**, que por sua vez tem prioridade sobre **Climatização sem alterações**. Os detalhes da linha temporal mostram o mesmo comportamento.

- Abaixo de **Automático / Manual**, **Retomar** inicia diretamente a contagem decrescente se houver apenas uma pausa. Uma pausa de grupo afeta todos os membros.
- Na linha temporal, selecionar uma pausa de zona abre sempre uma janela. Se houver apenas um motivo, escolha **Cancelar** para manter a pausa ou **Retomar** para iniciar a contagem decrescente na própria janela. Se outro controlo impedir a execução da programação, **Remover** elimina apenas a pausa de zona e mantém esse controlo.
- Use **Gerir** quando houver vários motivos ativos. Escolha o motivo a remover e confirme. A contagem decrescente aparece ao lado desse motivo e os outros continuam visíveis. A janela fecha-se quando resta apenas um motivo. Uma automação pode voltar a adicionar o seu motivo quando voltar a ser acionada.

Na Visão geral e na linha temporal, tem cinco segundos para selecionar **Anular**. O Velair só envia o pedido de remoção no fim da contagem decrescente. Fechar a janela da pausa ou o cartão de origem durante a contagem também cancela o pedido. **Anular** não restaura uma pausa que já expirou. As ações de retoma dos próprios cartões **Termóstato: vista técnica** e **Termóstato: utilização diária** têm efeito imediato.

Remover um motivo mantém todos os outros ativos. Quando o último termina, o Velair aplica o bloco atual se houver um bloco ativo e a execução da programação for permitida. Caso contrário, o equipamento permanece como está. O seletor Automático/Manual controla o [Ajuste manual](manual-control.pt-pt.md) separadamente.

<a id="boost"></a>
## Reforço

O reforço é aplicado por zona de climatização. Ele substitui temporariamente a programação de uma entidade e deixa as outras zonas funcionando normalmente.

Quando um reforço começa, o Velair captura o estado atual restaurável do termóstato daquela zona, incluindo modo HVAC e temperatura única ou intervalo completo, quando o Home Assistant os expõe. A captura também pode incluir opções suportadas do dispositivo, como a predefinição do dispositivo, o modo do ventilador, as definições de oscilação e a humidade-alvo. Essa captura é usada apenas para decidir o que deve acontecer quando o reforço termina.

Ao restaurar o estado guardado, o Velair evita reenviar modos HVAC e opções do dispositivo que já correspondem aos valores pretendidos. Se uma opção tiver de mudar, o Velair aplica-a antes da temperatura ou do intervalo final, para que uma predefinição do dispositivo não substitua a temperatura-alvo de retorno pretendida por uma temperatura antiga. O efeito da predefinição do dispositivo na programação nativa ou na duração da sobreposição continua a depender da integração do Home Assistant.

O reforço está disponível por serviços, scripts, automações e controlos de painel do Home Assistant. Isso mantém o editor principal focado na programação, permitindo automações avançadas como:

- aplicar um reforço a uma divisão por um botão;
- aplicar um reforço após detetar movimento;
- aplicar um reforço por um assistente de voz;
- aplicar um reforço com um modo HVAC preferido.

Quando um reforço expira ou é cancelado, o Velair resolve a zona afetada nesta ordem:

1. Se houver um bloco ativo de programação com modo HVAC explícito, o Velair aplica a temperatura-alvo programada.
2. Se houver um bloco ativo que desliga o termóstato, o Velair desliga-o.
3. Se não houver bloco ativo, o Velair restaura o estado capturado antes do reforço.
4. Se o bloco de temperatura ativo usar `Keep`, o Velair aplica a temperatura atual ou a gama completa desse bloco utilizando o modo HVAC guardado antes do reforço. As opções guardadas do dispositivo são restauradas, a menos que o bloco atual selecione outro valor. Se o modo guardado era Desligado, Keep utiliza, como habitualmente, o primeiro modo compatível que não seja Desligado. Modos guardados incompatíveis ou ausentes são assinalados como erros de entrega, sem que o Velair tente adivinhá-los.

Por exemplo, um equipamento no modo Arrefecimento a 24 °C pode receber temporariamente um Reforço no modo Aquecimento a 22 °C. Se o bloco ativo for Keep a 20 °C quando o Reforço terminar, o Velair regressa ao modo Arrefecimento a 20 °C, sem enviar primeiro os antigos 24 °C. Os blocos apenas de temperatura, com modo explícito, apenas de modo, apenas de opções e Desligado mantêm o seu comportamento normal. Esta regra específica de retorno não altera Keep durante a aplicação normal da programação.

O Velair guarda um retorno pendente antes de remover o Reforço. Se o Home Assistant reiniciar antes da confirmação da entrega, esse retorno é retomado utilizando o bloco em vigor nesse momento, mesmo quando **Aplicar programação ativo após arranque** está desativado. Isto conclui um retorno já iniciado; não reativa o Reforço nem aplica a programação de todas as zonas. A indisponibilidade temporária do equipamento utiliza a recuperação de entrega existente. Qualquer novo controlo manual, Reforço, pausa ou mudança de Perfil ou de modo Velair substitui o retorno antigo. O mesmo acontece se a zona for desativada ou reatribuída.

<a id="startup-behavior"></a>
## Comportamento ao iniciar

Por predefinição, o Velair restaura o estado armazenado do agendador após iniciar o Home Assistant, mas não força os aparelhos de climatização a uma temperatura-alvo da programação.

Em Definições, pode ativar **Aplicar programação ativo após arranque**. Quando ativado, o Velair aplica o bloco atualmente ativo aos termóstatos geridos após iniciar o Home Assistant, desde que o agendador esteja em modo automático. Um bloco iniciado num dia anterior continua a contar como bloco ativo até o início do próximo bloco semanal. Reforços ativos são respeitados.

Um retorno de Reforço inacabado é recuperado independentemente desta definição, como descrito em [Boost](#boost).

<a id="automation-blueprints"></a>
## Blueprints de automação

O Velair fornece blueprints opcionais do Home Assistant por meio da sua documentação:

- alternar entre ações escolhidas de Em casa/Ausente a partir de uma entidade consolidada de ocupação;
- pausar um ou mais termóstatos geridos enquanto qualquer janela ou porta selecionada estiver aberta;
- selecionar modos sazonais ou outras ações uma única vez após a confirmação de um novo intervalo sazonal, com notificações imediatas para leituras inválidas.

Eles usam eventos de estado do Home Assistant e atrasos configuráveis, não consultas periódicas. O blueprint de ocupação pode informar quando seu grupo consolidado, sensor template ou auxiliar permanece indisponível, sem executar ações de Em casa ou Ausente. O blueprint de janelas identifica a pausa que cria, para que fechar uma janela não remova uma pausa manual nem uma pausa de outra automação. Se um contacto permanecer desconhecido ou indisponível, o Home Assistant mostra uma notificação de diagnóstico após um atraso para o conjunto de termóstatos e a dispensa automaticamente após a recuperação; o contacto afetado ainda impede a retoma. Consulte [Blueprints de automação](blueprints.pt-pt.md) para configuração, exemplos, comportamento ao iniciar e a regra de uma automação por zona para contactos de janelas.

O [blueprint sazonal](blueprints/seasonal-climate-selection.pt-pt.md) confirma um novo intervalo sazonal durante 30 minutos por predefinição. As alterações dentro desse intervalo mantêm o prazo original; as ações são executadas uma vez por entrada no intervalo. Ao iniciar, verifica apenas o diagnóstico. Use o seu editor normal de ações do Home Assistant para selecionar modos do Velair. Configure um modo real de pausa e desligamento se o clima ameno deve interromper a climatização; ações vazias mantêm a operação atual inalterada.

<a id="portability"></a>
## Portabilidade

O separador Definições pode exportar e importar um ficheiro JSON com versão.

O ficheiro pode conter:

- programações dos termóstatos;
- modelos;
- predefinições partilhadas de blocos;
- definições do painel;
- aprendizagem do pré-condicionamento adaptativo;
- definições de perfis de climatização;
- definições de modos.

As exportações portáteis preservam os dois tipos de vínculo de modelos, referências de presets, relações de Mestre do pré-condicionamento, políticas de formato e referência de alvo e a autoridade e configuração partilhada dos grupos de divisão. As definições de zona também preservam programações opcionais de sensores do Room Assist, o nível de travagem selecionado, o número de passos da travagem Elevada por zona, margens mínimas separadas de solicitação/retirada e o limite opcional da temperatura-alvo programada, independentemente das programações de temperatura e dos Perfis. Âncoras aceitas de execução do mestre permanecem locais e não são exportadas. Exportar programações ou Perfis inclui os modelos e presets necessários, mostrados como secções adicionais selecionadas. Quando há dados de grupo, grupos, programações e Perfis necessários também são incluídos, mesmo começando por uma exportação de aprendizagem. Importações validam a configuração combinada, incluindo consumidores existentes de recursos partilhados substituídos. Presets são mesclados pela chave estável: os correspondentes são substituídos, enquanto os locais ausentes do ficheiro permanecem. Os ajustes de zona também preservam o Desligamento do equipamento e os seus tempos mínimos ligado/desligado, independentemente das programações térmicas e dos Perfis.

As exportações que incluem um Perfil com **Desligar e permitir ajustes externos** exigem o modelo portátil 40. As outras exportações mantêm o modelo exigido pelo conteúdo selecionado.

Inclua **Definições** e **Programações do termostato** para transferir os IDs dos sensores exteriores globais e as seleções que os utilizam. Se importar apenas as zonas, as seleções globais seguirão os sensores do destino. As exportações com sensores exteriores globais ou referências aos mesmos requerem no mínimo o modelo portátil 39.

Exporte **Definições** para incluir os grupos de compatibilidade HVAC e as respetivas preferências de notificação. Os ficheiros com estes grupos requerem o modelo portátil 38. O destino tem de gerir todos os equipamentos de climatização selecionados. As cópias de segurança não incluem os detalhes dos incidentes. Nos restantes casos, as exportações que incluem uma zona com **Novas tentativas automáticas de envio** desativadas usam o modelo 37. As cópias de segurança anteriores das zonas mantêm esta opção ativada por predefinição. Nos restantes casos, as exportações que incluem o Regresso planeado com **Restaurar configuração anterior** usam o modelo 36 e requerem um importador compatível com esse destino. As restantes exportações que incluem uma zona com alinhamento **Zero** usam o modelo 35 e exigem um importador compatível com o alinhamento do incremento de temperatura. As cópias de segurança antigas de zonas usam **Mínimo do dispositivo**. Nos demais casos, as exportações usam o modelo 34 quando incluem uma fonte da procura configurada
para um fornecimento partilhado ou termóstato. Estes ficheiros requerem o Velair
1.9.3-beta.11 ou uma versão posterior compatível. As exportações sem nenhuma destas definições usam o modelo 33, que o Velair 1.9.3-beta.9 e versões posteriores
compatíveis podem importar. As importações antigas suportadas usam histerese
quando não está configurada uma fonte da procura. Quando faltam as definições de
**Desligamento do equipamento**, a opção permanece desativada e os dois tempos
mínimos ficam a zero. Guarde uma exportação da versão anterior se precisar de voltar
a ela. Consulte [o exemplo de cópia de segurança](linked-schedule-examples.pt-pt.md#back-up-the-whole-setup).

Ao importar, o Velair permite escolher quais secções substituir. A importação substitui os dados selecionados; exporte antes se precisar de um ponto de recuperação. Definições de perfis e modos são portáteis, mas a sua seleção ativa não é. O Velair mantém IDs de perfis ativos que ainda existam e volta às programações predefinidas apenas quando nenhum deles permanece.

Toda nova exportação regista a sua unidade de temperatura. Ao importar um ficheiro de outro sistema de unidades, o Velair converte os valores térmicos selecionados para a unidade atual do Home Assistant. Valores associados a um termóstato disponível são alinhados ao incremento efetivo de temperatura; valores independentes usam uma precisão segura quando não existe um incremento comum de aparelho disponível. A alternativa manual por zona é portátil, enquanto o último incremento observado de uma entidade local é intencionalmente omitido da exportação. Exportações antigas sem unidade registada são indicadas no ecrã de importação e interpretadas como Celsius.

A aprendizagem do pré-condicionamento adaptativo é associado pelo ID exato da unidade de controlo: ID de entidade de climatização do Home Assistant para um dispositivo independente, ou ID interno estável do grupo para um grupo de divisão. A aprendizagem de unidades sem correspondência é mostrada antes da importação e ignorado. Para unidades correspondentes, substitui a calibração existente; aprendizagem local ausente do ficheiro é mantida. Históricos de grupos não são distribuídos entre os membros. Consulte [Grupos de divisão](room-groups.pt-pt.md#learning-and-membership-changes) antes de remover membros ou desfazer um grupo.

Restaurar um backup da aprendizagem de grupo também restaura a autoridade do grupo e as secções de configuração partilhada necessárias. Reveja essas dependências na prévia de importação; não é uma restauração isolada de calibração que mantém os membros inalterados.

Os valores de configuração do pré-condicionamento já estão incluídos em **Programações dos termóstatos**. A secção separada **Aprendizagem do pré-condicionamento** contém o histórico de calibração local acumulado com o uso.

<a id="maintenance"></a>
## Manutenção

O separador Definições mostra informações técnicas de versão:

- build do frontend;
- versão do modelo de exportação portátil;
- versão do armazenamento/modelo;
- versão da integração.

Também inclui a ação **Repor Velair**. Esta ação apaga todos os dados de
programação guardados no Velair, incluindo programações, modelos, definições
de visualização das zonas, reforços e pausas ativos, políticas de ajuste
externo por termóstato e ajustes manuais ativos, definições de Conforto e Room
Assist, definições e aprendizagem do Pré-condicionamento adaptativo e
comportamento de arranque. Em seguida, recria os valores predefinidos na unidade
correta para os termóstatos geridos atualmente. A seleção de categorias do
Diagnóstico e o registo de execução atual continuam disponíveis. As preferências
de navegação permanecem na sua conta do Home Assistant. Para restaurar os
separadores predefinidos, use **Repor separadores** no editor de menu. O Velair
pede confirmação antes de repor os dados de programação.

<a id="services"></a>
## Serviços

O Velair expõe serviços do Home Assistant para automações e scripts:

- `velair.set_temperature`
- `velair.set_hvac_mode`
- `velair.apply_schedule`
- `velair.boost`
- `velair.cancel_boost`
- `velair.activate_profile`
- `velair.deactivate_profile`
- `velair.enable_room_sensor_assist`
- `velair.disable_room_sensor_assist`
- `velair.pause`
- `velair.pause_zone`
- `velair.resume`
- `velair.resume_zone`
- `velair.set_external_change_policy`
- `velair.enter_manual_adjustment`
- `velair.resume_automatic_control`
- `velair.set_daily_schedule`
- `velair.copy_day_schedule`
- `velair.clear_schedule`
- `velair.update_block_preset`

Serviços que têm uma entidade como destino só funcionam com termóstatos selecionados na configuração. Se uma entidade não gerida for informada, o Velair rejeita a chamada antes de alterar qualquer coisa.

<a id="velairupdate_block_preset"></a>
### `velair.update_block_preset`

Atualize uma predefinição partilhada guardada utilizando a sua `preset_key` estável. Atualizações parciais preservam campos omitidos; a substituição explícita pode alterar sua ação. As mudanças afetam todas as referências e usam a validação normal, as prioridades de sobreposição e o recálculo de pré-condicionamento. Consulte [Automações de predefinições](preset-automations.pt-pt.md) para a referência de campos e exemplos de temperatura exterior, intervalos, opções de aparelhos e desligar/restaurar. Esse serviço altera uma definição partilhada; não seleciona outra predefinição para um bloco.

<a id="velairactivate_profile"></a>
### `velair.activate_profile`

Ative um perfil de climatização armazenado e aplique imediatamente o comportamento efetivo atual. Isso substitui o conjunto inteiro de perfis ativos; zonas não cobertas pelo perfil selecionado voltam às programações Predefinição. Use o ID estável do perfil mostrado pelo Velair, em vez do seu nome apresentado editável. Uma ativação direta define o seletor de modo como `manual`. Omitir `profile_id` ainda retorna às programações predefinidas por compatibilidade; novas automações devem utilizar explicitamente `velair.deactivate_profile`.

```yaml
action: velair.activate_profile
data:
  profile_id: vacation
```

<a id="velairdeactivate_profile"></a>
### `velair.deactivate_profile`

Desative todos os perfis ativos e retorne imediatamente cada zona à sua programação predefinida.

```yaml
action: velair.deactivate_profile
```

<a id="velairset_temperature"></a>
### `velair.set_temperature`

Defina uma entidade de climatização gerida para uma temperatura única ou um intervalo com limites inferior e superior. `hvac_mode` é opcional.

Esse é um serviço de conveniência restrito ao Velair, não um substituto de `climate.set_temperature` do Home Assistant. As diferenças são:

- aceita apenas entidades de climatização geridas pelo Velair;
- valida a temperatura-alvo de acordo com os funções e limites de temperatura conhecidos pelo Velair;
- usa as regras do Velair para escolha de modo HVAC quando um modo é informado ou quando o termóstato precisa de ser ligado.

Use os serviços nativos de climatização do Home Assistant para controlo genérico. Use `velair.set_temperature` quando uma automação precisar de agir apenas sobre termóstatos geridos pelo Velair.

Os campos opcionais `fan_mode`, `preset_mode`, `swing_mode`, `swing_horizontal_mode` e `humidity` também podem ser informados. O Velair aplica apenas os campos suportados pelo termóstato de destino.

```yaml
action: velair.set_temperature
data:
  entity_id: climate.living_room
  temperature: 21
  hvac_mode: heat
  fan_mode: quiet
```

Para um intervalo, omita `temperature` e informe os dois limites:

```yaml
action: velair.set_temperature
data:
  entity_id: climate.living_room
  target_temp_low: 20
  target_temp_high: 24
  hvac_mode: heat_cool
```

`temperature` e os campos de intervalo são mutuamente exclusivos. Os dois limites do intervalo precisam de ser informados juntos.

<a id="velairset_hvac_mode"></a>
### `velair.set_hvac_mode`

Defina um modo HVAC declarado diferente de desligado sem enviar uma temperatura-alvo. O Velair aceita apenas termóstatos geridos com execução local, valida o modo de acordo com a entidade e regista o comando como ação do Velair para que ele não seja confundido com um ajuste externo.

```yaml
action: velair.set_hvac_mode
data:
  entity_id: climate.living_room
  hvac_mode: auto
```

Use esse serviço quando uma automação do Velair precisar de alterar apenas o modo HVAC. O Velair não inclui temperatura única nem intervalo na chamada; a integração ou o aparelho ainda pode ajustar o seu próprio estado internamente quando o modo muda. Uma entrega bem-sucedida desativa o Room Assist ativo, pois o Velair deixa de controlar uma temperatura-alvo para aquele comando. Uma falha de entrega mantém o Room Assist inalterado e não emite evento de temperatura-alvo aplicada com sucesso.

Use `climate.set_hvac_mode` nativo do Home Assistant para controlo genérico fora do Velair. O modo `off` é rejeitado intencionalmente; use a pausa, programação ou ação de climatização adequada do Velair para essa intenção distinta.

<a id="velairapply_schedule"></a>
### `velair.apply_schedule`

Aplique imediatamente o bloco de programação ativo no momento. Se `entity_id` for omitido, o Velair aplica o bloco ativo a todos os termóstatos geridos.

```yaml
action: velair.apply_schedule
data:
  entity_id: climate.living_room
```

<a id="velairboost"></a>
### `velair.boost`

Substitua temporariamente o controlo de uma entidade de climatização. Quando o reforço termina, o Velair aplica a temperatura-alvo explícita da programação ativa, se houver, ou restaura o estado capturado antes do reforço quando não há temperatura-alvo explícita a aplicar.

```yaml
action: velair.boost
data:
  entity_id: climate.living_room
  temperature: 22
  duration_minutes: 45
  hvac_mode: heat
  fan_mode: high
```

O Velair captura o estado restaurável do termóstato antes de aplicar o reforço. Um reforço é rejeitado quando o termóstato está indisponível e esse estado não pode ser capturado com segurança.

Por predefinição, iniciar um Reforço exige `duration_minutes` e substitui qualquer Reforço existente. Para evitar substituir o ajuste de outra pessoa, use o campo opcional `expected_boost_start`.

- Envie a cadeia de caracteres `"none"` e uma duração para iniciar apenas quando não houver um Reforço ativo.
- Para editar um Reforço existente, envie o valor exato de `started_at` em `active_overrides` na resposta de programação do Velair. Omita `duration_minutes` para manter a hora de fim original ou indique uma nova duração para a alterar. O modo HVAC e as opções de climatização omitidas são preservados. Leia o valor atualizado de `started_at` antes de voltar a editar.

O Velair rejeita uma edição desatualizada se o Reforço tiver expirado, tiver sido cancelado ou substituído. Todos os Reforços continuam a ter uma hora de fim definida.

Um reforço com intervalo usa `target_temp_low` e `target_temp_high` no lugar de `temperature`, seguindo as mesmas regras de `velair.set_temperature`.

Em alternativa, forneça `temperature_offset` em vez de `temperature` ou de um intervalo de temperaturas-alvo. O Velair lê a temperatura-alvo atual comunicada pelo equipamento antes de remover as correções do Room Assist ou da preparação, soma a diferença com sinal uma única vez e inicia um Reforço comum com temperatura-alvo fixa. Não usa nem acompanha a temperatura-alvo da programação. A diferença usa a unidade de temperatura configurada no Home Assistant, incluindo grupos com dispositivos de unidades nativas diferentes: valores negativos reduzem a temperatura-alvo e positivos elevam-na, incluindo no arrefecimento.

Por exemplo, para reduzir a temperatura-alvo atual do equipamento em três graus:

```yaml
action: velair.boost
data:
  entity_id: climate.living_room
  temperature_offset: -3
  duration_minutes: 60
```

Para a elevar em dois graus:

```yaml
action: velair.boost
data:
  entity_id: climate.living_room
  temperature_offset: 2
  duration_minutes: 30
```

Se a temperatura-alvo calculada ultrapassar os limites efetivos de climatização do Velair, o Reforço relativo usa a temperatura-alvo suportada mais próxima e indica a temperatura pedida, a aplicada e o limite atingido numa única notificação persistente do Home Assistant. O arredondamento normal para o incremento de temperatura do equipamento não gera este aviso. Por exemplo, `28 °C + 5 °C` com máximo de `30 °C` inicia um Reforço a `30 °C`. Nos intervalos, os dois limites deslocam-se em conjunto, mantendo a largura: `20–24 °C + 3 °C` com máximo de `25 °C` torna-se `21–25 °C`. Uma diferença totalmente bloqueada por um limite continua a iniciar um Reforço com a temperatura-alvo inalterada.

Um Reforço relativo exige uma temperatura-alvo comunicada válida e um formato de alvo e modo HVAC compatíveis. Estados ausentes, inválidos ou indisponíveis são rejeitados; o Velair não os substitui pela temperatura da divisão nem por uma temperatura-alvo da programação. Os grupos exigem uma temperatura-alvo comum comunicada pelos equipamentos. Uma nova chamada de serviço lê novamente a temperatura-alvo e pode acumular diferenças; novas tentativas de envio e reinícios reutilizam a temperatura-alvo absoluta guardada. Duração, cancelamento, substituição e regresso seguem o mesmo comportamento dos outros Reforços. Os formulários do painel e do cartão continuam a aceitar temperaturas-alvo absolutas.

A notificação de limite é criada depois de o Home Assistant aceitar o Reforço limitado; uma falha na notificação não bloqueia o controlo de climatização. O aviso termina com o respetivo Reforço ou após uma substituição bem-sucedida. O arranque da integração limpa avisos antigos sem recalcular a diferença nem recriar o aviso. O evento `boost_started` indica a temperatura-alvo absoluta resolvida, como habitualmente.

<a id="velaircancel_boost"></a>
### `velair.cancel_boost`

Cancele antecipadamente um reforço ativo. O retorno segue o mesmo comportamento da expiração normal: um bloco de temperatura que usa `Keep` combina o seu alvo atual com o modo HVAC anterior ao Reforço, enquanto os blocos explícitos mantêm o comportamento normal. Sem um bloco de programação aplicável, o Velair restaura o estado guardado do equipamento, incluindo as opções suportadas do dispositivo. A chamada não tem efeito quando não há reforço ativo.

```yaml
action: velair.cancel_boost
data:
  entity_id: climate.living_room
```

<a id="velairenable_room_sensor_assist"></a>
### `velair.enable_room_sensor_assist`

Ative a assistência por sensor da divisão para um termóstato gerido. O termóstato já precisa de ter um sensor de temperatura da divisão configurado no separador Room Assist.

```yaml
action: velair.enable_room_sensor_assist
data:
  entity_id: climate.living_room
```

<a id="velairdisable_room_sensor_assist"></a>
### `velair.disable_room_sensor_assist`

Desative a assistência por sensor da divisão para um termóstato gerido. Se o Velair estava a aplicar uma temperatura-alvo assistida, ele restaura a temperatura-alvo atual da programação.

```yaml
action: velair.disable_room_sensor_assist
data:
  entity_id: climate.living_room
```

<a id="velairpause"></a>
### `velair.pause`

Pause a execução automática de programações. Omita `duration_minutes` para interromper a execução automática indefinidamente.

```yaml
action: velair.pause
data:
  duration_minutes: 60
```

<a id="velairresume"></a>
### `velair.resume`

Retome a execução automática de programações e aplique a programação atual.

```yaml
action: velair.resume
```

<a id="velairpause_zone"></a>
### `velair.pause_zone`

Pausa a execução automática de programações de uma entidade de climatização gerida, enquanto o restante Velair continua a funcionar. Omite tanto `duration_minutes` como `until_next_block` para pausar essa zona indefinidamente.

Define `until_next_block: true` para terminar esta pausa no início do próximo bloco da programação efetiva da zona. É usado o horário nominal do bloco, não um início antecipado do Pré-condicionamento adaptativo. O fim é fixado quando o serviço é chamado e mantém-se após reinícios; edições posteriores da programação não o alteram. Não pode ser combinado com `duration_minutes`, e a chamada falha sem alterar a zona se não existir um bloco futuro. Os outros motivos de pausa continuam a manter a zona pausada até também terminarem.

```yaml
action: velair.pause_zone
data:
  entity_id: climate.guest_room
  pause_id: external_control
  action: none
  until_next_block: true
```

O campo opcional `action` determina como o equipamento reage.

| Ação | No início da pausa | Se alguém ligar o equipamento durante a pausa |
| --- | --- | --- |
| `none` (predefinição do serviço) | Manter o estado atual. | Deixar ligado. |
| `turn_off` | Desligar. | Desligar novamente. |
| `turn_off_once` | Desligar uma única vez. | Deixar ligado. |

Use **Desligar e permitir ajustes externos** (`turn_off_once`) para permitir que alguém volte a ligar o aquecimento ou o arrefecimento através do Home Assistant ou do termóstato sem retomar a programação. A alteração não inicia um ajuste manual nem muda a hora de fim da pausa. Se outro motivo ativo exigir `turn_off`, o equipamento continua desligado.

Com `turn_off_once`, o Velair envia um único comando para desligar. Mesmo que o equipamento esteja indisponível, a programação fica em pausa. Para evitar desfazer uma alteração externa posterior, o Velair não repete o comando quando a ligação é restabelecida nem após um reinício. Renovar a mesma pausa `turn_off_once` com o mesmo identificador também mantém o equipamento como está.

Automações também podem enviar um `pause_id` opcional contendo de 1 a 128 letras, números, pontos, sublinhados, dois-pontos ou hífens, começando com uma letra ou número. Uma pausa identificada adiciona um motivo sem substituir motivos com outros IDs. Reutilizar o ID atualiza apenas esse motivo; repetir exatamente a chamada não tem efeito. As chamadas sem `pause_id` substituem as pausas independentes da zona por uma única pausa manual. O motivo [Ajuste manual](manual-control.pt-pt.md) é gerido separadamente.

Defina `expected_unpaused: true` para rejeitar o pedido se a zona já tiver algum motivo de pausa ativo, incluindo o ajuste manual. Os cartões **Termóstato: vista técnica** e **Termóstato: utilização diária** usam essa verificação para preservar uma pausa que tenha começado enquanto o formulário estava aberto. A verificação funciona com ou sem `pause_id` e considera apenas os motivos desta zona. Omita o campo ou use `false` para manter o comportamento predefinido descrito acima.

```yaml
action: velair.pause_zone
data:
  entity_id: climate.guest_room
  duration_minutes: 120
  action: turn_off
  pause_id: window_guard
```

<a id="velairresume_zone"></a>
### `velair.resume_zone`

Retome a execução automática de programações para uma entidade de climatização gerida. Por predefinição, o Velair aplica o bloco ativo no momento para esse termóstato, se houver. Se nenhum bloco se aplicar naquele momento, ele não altera o termóstato.

Quando `pause_id` é informado, o Velair remove apenas esse motivo. Outros motivos mantêm a zona pausada, e a programação só é aplicada após o fim do último motivo. Use `resume_all: true` para remover explicitamente todas as pausas independentes da zona. O ajuste manual é preservado. Omitir os dois campos mantém o comportamento antigo de retomar todos. Os campos não podem ser combinados, e `resume_all: false` sem um ID é rejeitado.

Motivos expiram de forma independente. Se algum motivo restante usa `turn_off`, a ação efetiva da pausa continua a ser desligar. Reforços são rejeitados enquanto a zona está pausada.

```yaml
action: velair.resume_zone
data:
  entity_id: climate.guest_room
  apply_current_schedule: true
  pause_id: window_guard
```

<a id="velairset_daily_schedule"></a>
### `velair.set_daily_schedule`

Substitua a programação de um dia da semana para um termóstato gerido.

```yaml
action: velair.set_daily_schedule
data:
  entity_id: climate.living_room
  weekday: monday
  blocks:
    - start: "06:30"
      action: set_temperature
      temperature: 21
      hvac_mode: heat
      fan_mode: quiet
    - start: "09:00"
      action: turn_off
    - start: "18:00"
      action: set_temperature
      temperature: 20
      hvac_mode: heat
```

Blocos de programação podem incluir valores opcionais de `fan_mode`, `preset_mode`, `swing_mode`, `swing_horizontal_mode` e `humidity`. Valores não suportados são removidos para o termóstato de destino antes de armazenar ou aplicar a programação.

Use `action: set_climate_options` com um ou mais desses campos e sem temperatura nem `hvac_mode` para chamar apenas seus serviços do Home Assistant. Por exemplo:

```yaml
action: velair.set_daily_schedule
data:
  entity_id: climate.living_room
  weekday: monday
  blocks:
    - start: "06:30"
      action: set_climate_options
      preset_mode: comfort
    - start: "22:00"
      action: set_climate_options
      preset_mode: eco
      fan_mode: quiet
```

<a id="velaircopy_day_schedule"></a>
### `velair.copy_day_schedule`

Copie um dia Predefinição guardado, incluindo a sua ligação de modelo e referências de predefinições, para dias da semana selecionados. Omita `target_entity_ids` para copiar dentro do termóstato de origem ou informe essa lista para copiar a outros termóstatos geridos. Cada combinação selecionada de termóstato/dia da semana é validada e guardada numa única transação.

```yaml
action: velair.copy_day_schedule
data:
  entity_id: climate.living_room
  source_weekday: monday
  target_weekdays:
    - tuesday
    - wednesday
    - thursday
```

Para copiar a mesma configuração de segunda-feira a outros termóstatos:

```yaml
action: velair.copy_day_schedule
data:
  entity_id: climate.living_room
  source_weekday: monday
  target_weekdays:
    - monday
  target_entity_ids:
    - climate.study
    - climate.bedroom
```

O serviço copia a última origem guardada sob o bloqueio de configuração. O campo opcional `expected_revision` rejeita a operação se a configuração tiver mudado; o painel fornece a sua revisão atual automaticamente. Perfis são editados e guardados por seu próprio fluxo de perfil completo. Copiar um dia independente guardado remove as ligações de modelo dos dias de destino selecionados; outros dias são mantidos.

<a id="velairclear_schedule"></a>
### `velair.clear_schedule`

Limpe a programação de um dia da semana. Omita `weekday` para limpar todos os dias desse termóstato gerido.

```yaml
action: velair.clear_schedule
data:
  entity_id: climate.living_room
  weekday: sunday
```

<a id="automation-events"></a>
## Eventos de automação

O Velair também dispara eventos do Home Assistant que podem ser usados como acionadores de automação. Esses eventos são transitórios; não são armazenados como configuração nem substituem as entidades de diagnóstico.

Todos os eventos de execução usam o mesmo tipo de evento do Home Assistant:

```text
velair_event
```

O campo `event` dos dados identifica mudanças do conjunto de perfis, mudanças do modo do agendador, temperaturas-alvo aplicadas, planos e observações do pré-condicionamento adaptativo, mudanças de conforto ambiental, mudanças de estado e temperatura-alvo do Room Assist, reforços e pausas de zona.

Consulte [Eventos de automação](automation-events.pt-pt.md) para as regras exatas de emissão, comportamento de eliminação de duplicados, campos disponíveis e um exemplo completo dos dados de cada tipo de evento.
