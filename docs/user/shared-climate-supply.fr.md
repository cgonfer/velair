<a id="shared-climate-supply"></a>
# Alimentation climatique partagée
<!-- velair-docs:start -->
Traductions: [Original en anglais](shared-climate-supply.md) · [Español](shared-climate-supply.es.md) · [Français](shared-climate-supply.fr.md) · [Deutsch](shared-climate-supply.de.md) · [Italiano](shared-climate-supply.it.md) · [Nederlands](shared-climate-supply.nl.md) · [Polski](shared-climate-supply.pl.md) · [Português (Brasil)](shared-climate-supply.pt-br.md) · [Português (Portugal)](shared-climate-supply.pt-pt.md) · [Русский](shared-climate-supply.ru.md) · [État des traductions](../translation-status.md)

<details>
<summary>État de cette traduction</summary>

| Information | État |
| --- | --- |
| Version de référence | 1.9.3-beta.19 |
| Dernière synchronisation | 2026-12-24 |
| Révision linguistique | Traduction assistée par IA |
| Par rapport à l’original | Synchronisée avec l’original anglais. |

</details>

---
<!-- velair-docs:end -->

L’alimentation climatique partagée commande un `switch` commun, par exemple un relais de demande de chaudière, en fonction de la demande des thermostats associés. Velair peut estimer cette demande à partir de la température des pièces ou suivre l’activité signalée par les thermostats. Activez l’alimentation dans **Contrôle de l’alimentation** une fois sa configuration terminée.

<a id="configure-a-supply"></a>
## Configurer une alimentation

Ouvrez **Contrôle de l’alimentation** dans le panneau Velair et choisissez **Ajouter une alimentation**. Sélectionnez une entrée pour modifier ses détails à côté de la liste, ou dessous sur un écran étroit. Si aucune alimentation n’existe, l’invite propose **Ajouter une alimentation**. La liste **Alimentations partagées** contient des circuits de chauffage ou de refroidissement commandés ; elle est distincte du regroupement général des thermostats.

Utilisez **Monter** et **Descendre** à côté des alimentations enregistrées pour organiser cette liste. Le sélecteur d’alimentation de l’éditeur de cartes reprend cet ordre. Déplacer une alimentation enregistre sa position indépendamment des modifications en attente et conserve sa configuration de contrôle automatique. Consultez [Ordre des bibliothèques](usage.fr.md#library-order).

Renseignez le **Nom de l’alimentation**, choisissez un interrupteur existant, sa **Fonction de l’alimentation** (Chauffage ou Refroidissement), puis les thermostats gérés desservis par le circuit. Chaque interrupteur ne peut appartenir qu’à une alimentation. Les interrupteurs de commande propres à Velair ne peuvent pas servir de sorties.

La fonction décrit ce que fournit l’équipement partagé. Elle ne modifie pas les modes HVAC des thermostats : une source de chauffage répond uniquement à la demande de chaleur, une source de refroidissement uniquement à celle de froid.

Chaque entrée indique la fonction, le nombre de thermostats, l’interrupteur choisi et l’état enregistré de la commande automatique. Modifiez le nom, l’interrupteur et la fonction directement dans le résumé supérieur, à côté de la commande d’activation. Chaque réglage n’apparaît qu’une fois ; il n’y a pas de section séparée de réglages de l’alimentation. **État de l’interrupteur** correspond à l’état observé de l’entité ; le résumé de commande dans la liste décrit les réglages enregistrés. Le bouton d’activation modifie un brouillon jusqu’à l’enregistrement : il peut donc être activé sans enregistrement alors que l’état enregistré indique Désactivé. La demande n’est pas évaluée lorsque la commande est désactivée ou suspendue. Les boutons d’information expliquent ces distinctions, le contrôle exclusif, la fonction et la temporisation sans développer le formulaire principal.

Utilisez **Supprimer l’alimentation** (la corbeille) dans son entrée ; la suppression reste un brouillon jusqu’à l’enregistrement des alimentations. Développez **Options de temporisation**, **Demande et hystérésis** ou **Thermostats associés** pour modifier cette partie. L’aide à côté du titre ouvre un résumé et ce guide. Passer d’une alimentation à une autre conserve les modifications non enregistrées. **Enregistrer les alimentations**, en bas de l’éditeur, applique toute la liste modifiée, suppressions comprises. L’action reste visible pendant la modification d’un brouillon lorsque le bas de l’éditeur est hors écran. Elle reste disponible dans l’état vide après suppression de la dernière alimentation. Comme dans Modèles et Préréglages, aucun bouton distinct ne permet d’abandonner les modifications. Quitter l’onglet avec des modifications demande si vous souhaitez les abandonner ; revenir restaure ensuite la liste enregistrée. La navigation attend la fin d’un enregistrement ou d’une demande de reprise.

Rétablir toutes les valeurs enregistrées efface le brouillon : les mises à jour de configuration en direct et **Reprendre la commande automatique** redeviennent disponibles. Les modifications enregistrées atteignent les autres panneaux connectés même si la demande ne change pas.

Dans **Demande et hystérésis**, choisissez la **Source de demande** de l’alimentation.

- **Hystérésis** est l’option par défaut. Velair compare la température de la pièce à la consigne pour estimer quand demander ou arrêter le chauffage ou le refroidissement.
- **Activité du thermostat** suit l’activité de chauffage ou de refroidissement signalée. Choisissez cette option seulement après avoir vérifié que le thermostat signale une activité de chauffage ou de refroidissement alors que l’alimentation partagée est encore à l’arrêt.

Les thermostats associés sont réglés par défaut sur **Utiliser la source de demande de l’alimentation**. Vous pouvez choisir une source différente dans **Thermostats associés**. Si un thermostat n’est pas en mesure de signaler la demande avant le démarrage de l’alimentation, choisissez **Utiliser l’hystérésis** dans sa ligne.

Pour les thermostats qui utilisent l’**Hystérésis**, choisissez le comportement et les écarts d’hystérésis de l’alimentation. Chaque thermostat hérite du comportement et peut utiliser des valeurs numériques différentes. Dans la ligne de chaque thermostat sélectionné, **Hystérésis du thermostat** permet de choisir **Utiliser l’hystérésis de l’alimentation** ou **Valeurs d’hystérésis personnalisées**. Les exceptions numériques et les limites effectives figurent sous la source de demande du thermostat. Avec l’**Hystérésis personnalisée**, chaque valeur peut être héritée séparément. Ces valeurs sont des écarts de température dans l’unité actuelle du panneau. Un changement d’unité les convertit comme des écarts. Le passage à l’**Activité du thermostat** conserve les valeurs d’hystérésis enregistrées pour un usage ultérieur.

Les champs numériques signalent les valeurs invalides pendant la saisie. L’hystérésis doit être finie et non négative ; une exception vide hérite de la valeur de l’alimentation. L’enregistrement est indisponible tant qu’une alimentation contient des nombres invalides ; la liste identifie celle à corriger.

Enregistrez explicitement pour appliquer la configuration. Activer une alimentation donne à Velair le contrôle automatique exclusif de son interrupteur. Évitez qu’une autre automatisation commande continuellement la même sortie.

Les échecs d’enregistrement apparaissent à côté de l’action d’enregistrement. Les erreurs de configuration identifient l’alimentation, le champ et la correction ; Velair sélectionne l’alimentation, ouvre la section concernée, marque le champ et lui donne le focus. Les erreurs Home Assistant ou de connexion conservent leur explication d’origine sans être attribuées à un champ sans rapport. Les brouillons restent disponibles pour corriger et réessayer, même après suppression de la dernière alimentation.

<a id="live-status"></a>
## État en direct

Choisissez **État en direct** dans l’en-tête de détail d’une alimentation enregistrée pour ouvrir son moniteur en lecture seule. Il utilise les réglages enregistrés même si l’éditeur contient un brouillon. Les nouvelles alimentations doivent être enregistrées avant d’avoir un moniteur.

Le résumé montre l’état de l’interrupteur rapporté par Home Assistant, le nombre de thermostats demandeurs et l’état du contrôle automatique, y compris les attentes de durée minimale d’arrêt ou de délai d’arrêt. Une demande et un interrupteur allumé ne confirment ni chauffage, refroidissement, ouverture de vanne ni débit physiques.

Lorsque la demande est évaluée à partir de la température et que les relevés sont disponibles, le thermostat affiche une ligne de température avec la mesure actuelle, la consigne effective et les seuils de démarrage et d’arrêt. Une bande hachurée de la même couleur de thème que Room Assist marque l’intervalle entre limites, indépendamment de la demande. Quand la pièce demande l’alimentation, une fine flèche colorée suit la ligne du relevé actuel vers la limite d’arrêt : orange pour chauffer, bleue pour refroidir. Elle indique la direction de température demandée, pas un transfert thermique ou fonctionnement physique confirmé. Sans demande, la flèche disparaît et le repère actuel est neutre ; la bande statique reste visible. La température augmente de gauche à droite en chauffage comme en refroidissement. Valeurs et seuils restent lisibles sans survol, y compris sur mobile. Valeurs actuelle et cible sont centrées sur leur position réelle ; les étiquettes proches utilisent des lignes séparées. Chaque repère regroupe température de seuil et écart signé à la cible, sans tableau distinct des limites.

Les libellés soulignent la prochaine limite pertinente. Pendant la demande, **S’arrête à** identifie l’arrêt. Avant le franchissement du seuil de démarrage par le relevé, ce seuil est simplement la **Limite inférieure** en chauffage ou **Limite supérieure** en refroidissement. Après franchissement dans la bande conservée, **Redémarre à** identifie la limite du prochain cycle. Sans demande, **Démarre à** est mis en évidence et l’autre borne reçoit un libellé neutre. Les limites identiques partagent un repère. Une demande inconnue reste neutre sans supposer de requête.

Pour les thermostats qui utilisent l’**Activité du thermostat**, la ligne de température affiche la mesure actuelle et la consigne ou la plage de consignes signalée par le thermostat, lorsqu’elles sont disponibles. Des vagues orange indiquent une demande de chauffage et des vagues bleues une demande de refroidissement. À l’arrivée d’une nouvelle demande pendant que vous consultez le moniteur, elles s’animent une fois puis restent immobiles jusqu’à la fin de la demande. Si la réduction des animations est activée, elles restent toujours immobiles. Le résumé de l’alimentation affiche séparément l’état observé de l’interrupteur et le délai éventuel. Si l’activité n’est pas signalée, la demande est indiquée comme inconnue.

Lorsque Room Assist contrôle la demande, le moniteur identifie cette source et utilise sa sonde de pièce et ses limites confirmées, sans considérer la consigne corrigée du thermostat comme cible ambiante. La question **Pourquoi l’hystérésis de mon alimentation n’est-elle pas utilisée ?** ouvre une explication de sa priorité et des réglages enregistrés inactifs. Elle reste fermée jusqu’à sélection et conserve son état pendant les mises à jour. Les instructions normales de démarrage/arrêt ne sont pas répétées sous le graphique ; les données indisponibles ou non évaluées gardent une explication. Par exemple, une cible de 17 °C avec des limites Room Assist à 16 et 18 °C implique un écart de démarrage de 1 °C sous la cible et d’arrêt de 1 °C au-dessus, même si l’écart de démarrage d’alimentation inutilisé vaut 0.2 °C. Les plages natives Room Assist peuvent utiliser une seule limite : des repères confondus ne signifient pas une distance nulle à la cible. Les relevés absents ou la demande non évaluée sont explicites, sans conserver une ancienne requête comme donnée en direct. Thermostats éteints et alimentations désactivées ou suspendues gardent les relevés actuels disponibles sans présenter de cibles ou limites non évaluées.

Le moniteur reçoit les mises à jour lorsqu’il est ouvert et arrête son abonnement à la fermeture. Il montre les derniers relevés rapportés à Home Assistant ; il n’augmente pas la fréquence des appareils, ne simule pas de températures et ne stocke pas d’historique.

<a id="how-estimated-demand-works"></a>
## Fonctionnement de la demande estimée

Les nouvelles alimentations du panneau utilisent **Arrêt à la cible**, avec une **Hystérésis d’activation** de **0.3 °C** ou **0.54 °F** et une **Hystérésis de désactivation** nulle. Ces différences sont équivalentes ; les exceptions héritent des valeurs de l’alimentation sauf choix personnalisé. Les exemples suivants utilisent d’autres valeurs pour expliquer chaque comportement.

Lorsque la source de demande est l’**Hystérésis**, elle définit un seuil de démarrage et un seuil d’arrêt. Entre les deux, la demande précédente est conservée. Toutes les comparaisons incluent le seuil lui-même. Ces exemples utilisent une cible de 22 °C :

Les valeurs d’hystérésis sont des écarts de température par rapport à la cible. L’hystérésis d’activation détermine le début de la demande. Celle de désactivation définit l’écart au-delà de la cible, dans le sens du chauffage ou du refroidissement, pour terminer la demande. Arrêt à la cible utilise une hystérésis de désactivation nulle. Symétrique applique la même valeur de chaque côté ; Hystérésis personnalisée permet de régler les deux séparément.

| Comportement | Valeurs | Chauffage : démarrage / arrêt | Refroidissement : démarrage / arrêt |
| --- | --- | --- | --- |
| Arrêt à la cible (par défaut) | Hystérésis d’activation 0.5 °C | ≤21.5 / ≥22 °C | ≥22.5 / ≤22 °C |
| Symétrique | Hystérésis symétrique 0.5 °C de chaque côté | ≤21.5 / ≥22.5 °C | ≥22.5 / ≤21.5 °C |
| Hystérésis personnalisée | Hystérésis d’activation 0.5 °C; Hystérésis de désactivation 0.2 °C | ≤21.5 / ≥22.2 °C | ≥22.5 / ≤21.8 °C |

Le diagramme de **Demande et hystérésis** évolue lorsque vous modifiez la fonction, le comportement ou les distances. Il utilise une cible d’exemple identifiée, pas la cible actuelle d’un thermostat. Les températures figurent à côté des repères de démarrage et d’arrêt ; des cotations relient chaque distance à la cible d’exemple. L’axe identifié de température ambiante augmente vers la droite. La note inférieure explique qu’entre démarrage et arrêt une demande existante continue ; sinon, aucune ne commence. Entre les limites, la demande précédente est conservée. Le chauffage demande l’alimentation du côté froid, le refroidissement du côté chaud. Le diagramme explique la demande estimée sans simuler l’équipement ni les délais. Sa cible d’exemple est 22 °C ou 72 °F. Si un nombre est vide, incomplet ou invalide pendant la saisie, un diagramme gris sans températures conserve la hauteur de l’aperçu jusqu’à ce qu’il redevienne valide.

L’**Hystérésis d’activation** est l’écart à la cible avant de demander chauffage ou refroidissement. L’**Hystérésis de désactivation** est l’écart au-delà de la cible avant la fin de la demande. L’**Hystérésis symétrique** applique le même écart de chaque côté ; ce n’est pas la largeur totale de bande. L’**Hystérésis personnalisée** règle activation et désactivation séparément. Les deux acceptent zéro ; avec deux zéros, exactement à la cible signifie aucune demande. Dans la bande après redémarrage ou changement de cible ou d’hystérésis, aucune nouvelle demande n’est supposée. Changer de comportement conserve les valeurs d’arrêt personnalisées, réutilisées au retour à **Hystérésis personnalisée**.

**Arrêt à la cible** est le point de départ recommandé pour les thermostats ordinaires. **Symétrique** et **Hystérésis personnalisée** sont des choix avancés : le thermostat peut fermer sa vanne ou arrêter son compresseur à la cible avant que la pièce n’atteigne le seuil d’arrêt au-delà de celle-ci. La source partagée pourrait rester demandée. Ces réglages estiment la demande ; ils ne changent pas les limites propres au thermostat et ne forcent pas le débit de chaleur.

Gardez séparés les seuils des alimentations en chauffage et en refroidissement partageant un thermostat à plage. De grandes distances d’arrêt peuvent maintenir une demande de chauffage alors que le refroidissement commence, ou inversement. Les alimentations agrègent la demande indépendamment ; elles ne fournissent aucun interverrouillage entre sorties opposées. Utilisez des interverrouillages d’équipement appropriés si nécessaire.

La source est demandée dès qu’au moins un thermostat associé présente une demande valide. Un thermostat éteint ou une direction HVAC incompatible ne demande aucune alimentation, sauf une demande valide en attente d’[Arrêt de l’équipement](#equipment-shutdown) appartenant à Room Assist. Les températures absentes ou indisponibles produisent une demande inconnue ; elles ne conservent pas indéfiniment une ancienne demande. Les autres pièces valides peuvent toujours demander l’alimentation. Sans pièce ayant une demande valide, l’arrêt est demandé après le délai configuré.

Les cibles actuelles sont utilisées, y compris les changements manuels et celles du préconditionnement adaptatif ou de Retour prévu. Une pause de programmation ne désactive pas le contrôle d’alimentation. Une plage valide utilise par défaut sa limite basse pour chauffer et haute pour refroidir. Pour une plage fixe Chauffage ou Refroidissement avec **Consigne de référence** dans **Paramètres → Équipements et groupes**, le contrôle utilise cette limite et la direction du mode fixe. Une cible ambiguë ne peut demander l’alimentation.

<a id="how-thermostat-activity-works"></a>
## Fonctionnement de la demande selon l’activité du thermostat

Dans Home Assistant, ouvrez **Outils de développement → États** et recherchez l’entité `climate` du thermostat. Vérifiez que son attribut `hvac_action` passe à `heating` ou `cooling`, selon le cas, alors que l’alimentation partagée est encore à l’arrêt. Faites cette vérification avant de choisir **Activité du thermostat**. Un thermostat qui ne signale son activité qu’après le démarrage de l’alimentation a besoin d’une autre source de demande pour la démarrer.

Un thermostat disponible et dans un mode HVAC compatible demande l’alimentation lorsque son activité correspond à la fonction de celle-ci. Un thermostat inactif ne la demande pas. Si l’activité est absente ou non reconnue, la demande est inconnue et ne peut pas déclencher l’alimentation. Velair continue d’utiliser la source choisie. Pour suivre la température de ce thermostat, choisissez **Utiliser l’hystérésis** sur sa ligne. Les autres thermostats dont la demande est valide peuvent toujours solliciter l’alimentation.

Lorsqu’un groupe de pièce utilise l’**Activité du thermostat**, Velair examine le thermostat sélectionné comme destinataire ou tous les thermostats du groupe, selon le réglage **Envoi des commandes**. Tout membre actif dont l’activité correspond à la fonction de l’alimentation peut demander celle-ci. Si aucun ne la demande et que l’activité d’un membre est inconnue, la demande du groupe est inconnue.

<a id="room-assist"></a>
## Room Assist

Un panneau d’information bleu en tête de **Demande et hystérésis**, avant le sélecteur, explique la priorité de Room Assist et quand l’hystérésis de l’alimentation s’applique.

Lorsque Room Assist contrôle la cible active d'une pièce, l'alimentation partagée suit sa demande effective confirmée, quelle que soit la source configurée. Pendant la régulation ordinaire, la phase `towards_upper` du chauffage fixe demande de la chaleur et `towards_lower` du refroidissement fixe demande du froid. Le contrôle de plage native suit sa direction confirmée. Les limites de commutation de Room Assist restent prioritaires ; l'hystérésis de l'alimentation et les exceptions de pièce ne s'appliquent pas une seconde fois.

Pendant une préparation anticipée avec un décalage de consigne positif configuré, Room Assist inclut aussi la demande temporaire de chauffage ou de refroidissement de cette préparation dans sa demande effective. Sa phase d'hystérésis ordinaire est conservée séparément. Par exemple, un objectif de chauffage à `21 °C` avec une marge de préparation de `0.1 °C` peut demander de la chaleur jusqu'à `20.9 °C`, même si la phase ordinaire était au repos. Le refroidissement vers `24 °C` suit la même logique à `24.1 °C`. La consigne temporaire de l'appareil n'est pas un nouvel objectif pour la pièce. À la fin du supplément, Room Assist reprend sa demande ordinaire, ce qui peut arrêter ou poursuivre la demande. L'alimentation applique toujours ses délais, durées minimales et agrégation entre pièces existants, sans règle de préparation distincte.

Seule l'intention de contrôle actuelle et confirmée est utilisée. Une cible assistée invalide ou en attente reste inconnue jusqu'à une confirmation valide. Le retrait de la préparation invalide également son ancienne demande temporaire si la restauration de la cible normale échoue.

La cible corrigée du thermostat n'est pas comparée à un capteur externe de la pièce. Room Assist peut cesser de demander l'alimentation alors que le thermostat affiche encore la même cible ajustée.

Sans Room Assist, l’alimentation utilise la source de demande configurée. Avec l’**Hystérésis**, un décalage de préparation peut modifier la consigne du thermostat utilisée pour estimer la demande. Avec l’**Activité du thermostat**, la demande suit l’activité signalée par le thermostat pendant la préparation.

<a id="equipment-shutdown"></a>

### Arrêt de l’équipement

L’[Arrêt de l’équipement](room-assist.fr.md#equipment-shutdown) facultatif de Room Assist peut maintenir un équipement éteint en conservant la cible et l’hystérésis actuelles de la pièce. Le Contrôle de l’alimentation suit cette même demande thermique ; il n’applique pas sa propre hystérésis à la consigne corrigée et ne traite pas un démarrage protégé en attente comme une nouvelle cible.

À l’apparition d’une demande, le **Délai d’allumage** de l’Alimentation commence immédiatement, même pendant la **Durée minimale d’arrêt** de l’équipement. Ces attentes s’écoulent en parallèle de la protection minimale d’arrêt restante de l’alimentation. La source ne peut démarrer que si la demande reste valide et qu’au moins un terminal associé dispose d’un mode de marche compatible et d’une cible disponibles et acceptés. L’équipement n’attend pas l’allumage de la source pour accepter sa propre demande de démarrage.

Par exemple, si l’équipement garde `60` secondes de protection et que l’Alimentation exige `20` secondes de demande continue, les deux décomptes commencent avec la demande. La source peut démarrer après `60` secondes, sous réserve de la transmission et de sa propre protection ; on n’ajoute pas encore `20` secondes. La demande continue d’une autre pièce ne réinitialise pas cette horloge partagée de confirmation.

À la fin de la demande thermique globale, le **Délai d’arrêt** commence pendant qu’une **Durée minimale de marche** d’équipement se termine encore. Une source déjà allumée est maintenue jusqu’à l’échéance la plus tardive, sans nouveau délai d’extinction complet après le maintien de l’équipement. Ce maintien seul ne peut pas démarrer une source éteinte. Les autres pièces peuvent encore demander la source ; un terminal indisponible ou un échec de commande Arrêt ne peut pas maintenir la demande indéfiniment.

Les sorties protègent des équipements différents. Leurs intervalles minimaux d’arrêt commencent à leurs propres transitions de mode ou d’interrupteur : les attentes coordonnées ne forment donc pas toujours un maximum universel unique. Le contrôle automatique ne raccourcit pas une protection valide d’une sortie physique parce qu’une autre a fini d’attendre.

En cas de perte du capteur de pièce, Room Assist rétablit le mode et la consigne alors programmés dès que la protection au démarrage le permet. L’alimentation revient à la source de demande configurée après acceptation de ce rétablissement. Si les données de cette source sont inutilisables, la demande est inconnue. Une alimentation suspendue manuellement reste suspendue pendant toute l’opération.

Utilisez l’interrupteur pour une **source partagée distincte**, par exemple un relais de demande de chaudière. Un interrupteur qui arrête indirectement le même équipement géré crée deux voies de commande pour un appareil et n’est pas pris en charge comme second actionneur d’arrêt. Velair ne peut pas déduire des relations physiques arbitraires entre interrupteur et équipement. Le graphique Room Assist sépare demandes des équipements et états des sources associées ; une commande acceptée ou un état de marche ne prouve ni flux thermique, ni ouverture de vanne, ni fonctionnement physique du compresseur.

<a id="timing-and-manual-control"></a>
## Temporisation et commande manuelle

Le **Délai d’allumage** exige une demande continue avant le démarrage. Si elle disparaît ou devient inconnue, le décompte repart de zéro. Il appartient à l’alimentation : une pièce peut cesser de demander pendant qu’une autre continue sans le réinitialiser. La **Durée minimale d’arrêt** retarde un nouveau démarrage depuis l’arrêt de l’interrupteur. À l’apparition de la demande, l’attente est la plus longue entre la **durée minimale d’arrêt restante** et le **délai d’allumage complet**. Ils ne s’additionnent pas.

Exemple avec 60 secondes de durée minimale d’arrêt et 20 secondes de délai d’allumage :

- Après un jour d’arrêt, la protection est écoulée : attendez seulement 20 secondes depuis la demande.
- Si elle apparaît immédiatement après l’arrêt, attendez 60 secondes, le plus long des deux temps.
- Si elle apparaît 50 secondes après l’arrêt, il reste 10 secondes de protection : attendez 20 secondes depuis la demande, pour démarrer 70 secondes après l’arrêt.

La demande doit persister pendant toute l’attente. État en direct montre le temps restant et si la confirmation de demande ou la durée minimale d’arrêt bloque le démarrage. Mettre une option à zéro désactive seulement cette attente ; l’autre reste applicable.

Le **Délai d’arrêt** exige une période continue sans demande avant l’arrêt ; son retour annule le délai. Les trois réglages acceptent des secondes entières de 0 à 86 400 et valent zéro par défaut. Aucune durée minimale de marche ne maintient la source active lorsque les vannes peuvent être fermées.

Renommer une alimentation ou modifier une distance d’arrêt actuellement inutilisée ne redémarre ni son cycle de demande ni son délai d’arrêt. Réactiver une alimentation utilise la dernière transition d’arrêt signalée par l’interrupteur pour respecter la durée minimale d’arrêt.

Éteindre en dehors de Velair l’interrupteur d’une alimentation activée suspend le contrôle automatique. Une notification persistante de Home Assistant et une entrée Activité expliquent cet arrêt externe et la pause jusqu’à reprise. Le motif apparaît aussi près de **Reprendre la commande automatique** et dans État en direct. Les températures disponibles restent visibles pendant la pause. Reprenez le contrôle pour réévaluer la demande ; cela n’allume pas nécessairement l’alimentation. Un nouveau délai d’allumage commence lorsque la demande est confirmée, et la durée minimale d’arrêt reste applicable. La suspension est enregistrée entre les redémarrages. Enregistrer d’autres modifications ne l’efface pas. Désactiver ou supprimer demande l’arrêt de l’ancienne sortie.

Un arrêt manuel plus récent prime sur un enregistrement ou une reprise déjà en cours. Reprenez explicitement de nouveau si vous souhaitez la commande automatique après cet arrêt. La suspension manuelle reste également enregistrée pendant une migration des unités et un redémarrage.

Un interrupteur indisponible ou une commande échouée apparaît dans l’alimentation. Les tentatives de transmission sont limitées et ne se répètent pas à chaque mise à jour d’un capteur. L’acceptation d’une commande par Home Assistant ne prouve pas le fonctionnement physique de l’équipement.

Les alimentations importées sont désactivées et suspendues. Vérifiez la sortie, les pièces et les sources de demande, activez l’alimentation, enregistrez puis reprenez explicitement la commande automatique lorsque cela convient. Les sauvegardes qui incluent des sources de demande configurées nécessitent au minimum le modèle portable 34. L’alignement du pas de température sur **Zéro** nécessite le modèle 35 et la destination **Rétablir la configuration précédente** nécessite le modèle 36. Les [sections exportées](usage.fr.md#portability) déterminent le modèle utilisé par Velair.

<a id="supply-correction-notices"></a>
## Avis de correction de l’alimentation

Si le contrôle automatique est actif, que Home Assistant signale que l’interrupteur est en marche et qu’il n’y a aucune demande, Velair demande l’arrêt après le délai configuré. Si la mise en marche signalée ne correspond à aucune commande de Velair et que Home Assistant signale un passage à l’arrêt correspondant à sa demande, Velair publie un avis de correction individuel. Une correction est comptabilisée uniquement si le contexte Home Assistant relie le passage à l’arrêt à la demande de Velair et si l’absence de demande est établie.

Trois corrections pour la même alimentation et le même interrupteur en dix minutes déclenchent un avis de corrections répétées. Les corrections individuelles, les corrections répétées et les suspensions ont chacune leur propre notification et leur propre limite d’une fois toutes les 15 minutes par alimentation et par interrupteur. Réattribuer l’interrupteur remet à zéro le compteur de corrections répétées. Velair publie une notification persistante dans Home Assistant. Si l’intégration Activité est disponible, Velair ajoute également une entrée pour l’interrupteur dans **Activité**.

Ouvrez l’événement de mise en marche de l’interrupteur dans **Activité** pour voir si Home Assistant indique l’action ou l’automatisation qui l’a déclenché. Si seul un changement d’état est enregistré, recherchez une commande ou une actualisation de l’état dans les journaux de l’intégration de l’appareil. Une intégration peut par exemple signaler un arrêt dès qu’elle reçoit la demande, puis signaler à nouveau l’état en marche alors que le relais physique est resté enclenché. Les avis décrivent les états signalés et les demandes d’arrêt de Velair. Consultez le retour d’état de l’appareil pour vérifier la commutation physique.

<a id="preconditioning-master-and-performance"></a>
## Maître de préconditionnement et performances

Le [Maître de préconditionnement](adaptive-preconditioning.fr.md#preconditioning-master) contraint le début de préparation des pièces dépendantes. L’alimentation partagée suit au contraire la demande des pièces. Une chaudière commandée par des TRV ne nécessite pas automatiquement un maître ; Velair ne crée pas de dépendances entre ces réglages.

Le contrôleur écoute les entités configurées et utilise un seul traitement regroupant les mises à jour et au maximum une minuterie par alimentation. Il ne sonde pas, n’enregistre pas d’échantillons de température et ne nécessite pas de navigateur ouvert. Les changements courants de température sans changement significatif de l’état de commande ne diffusent pas de nouvel instantané complet du panneau.
