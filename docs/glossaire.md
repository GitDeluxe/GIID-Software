# Glossaire Mnemo

> Vocabulaire de référence pour le projet **Mnemo** et plus largement l'écosystème
> [`@giid/lain-*`](https://mnemo.giid.fr).
>
> Ce glossaire est la **source canonique** des définitions. Quand le CDC, un ADR,
> un README ou un commentaire de code utilise un terme listé ici, il doit
> respecter la définition donnée — pas de variantes locales.

---

## A

### **Adapter (embedding adapter)**
Implémentation de l'interface `EmbeddingAdapter` (`packages/embeddings/src/index.ts`).
Transforme une chaîne en `Float32Array` de dimension fixe. Quatre adapters de
référence : **Ollama** (défaut), **OpenAI** (v0.3), **Mock** (tests), **Custom**
(extension). Voir aussi : *Embedding*.

### **ADR — Architecture Decision Record**
Document court daté décrivant une décision d'architecture non triviale. Vit
sous `docs/ADR/NNNN-titre.md`. Quatre fichiers seedés à v0 (monorepo,
multi-runtime, schema-versioning, embedding-storage). Un ADR avec
*Impact Lain = Famille* engage tous les futurs modules `@giid/lain-*` et requiert
validation explicite de Grégory.

### **Agent**
Identifiant textuel de l'entité qui écrit dans la mémoire (ex. `claude-code`,
`openclaw`, `mnemo-cli`, `user`). Stocké dans `episodes.agent` et
`provenance.agent`. Le champ est **obligatoire** sur tout `remember()` : sans
agent, pas de provenance auditable. Voir aussi : *Provenance*.

### **AGPL — GNU Affero General Public License v3**
Licence du **cœur** (`@giid/lain-mnemo`). Garantit qu'un fork hébergé en SaaS
reste open-source. Les packages satellites (client, embeddings, CLI, inspector)
sont en MIT pour permettre l'intégration dans des produits propriétaires sans
friction légale. Voir aussi : *MIT*, *Licensing split*.

### **Aliases**
Liste optionnelle de noms alternatifs pour une entité. Stockée en JSON dans
`entities.aliases`. Mergée additivement lors d'un re-upsert (un alias n'est
jamais perdu — voir le test `entities.test.ts`).

---

## B

### **better-sqlite3**
Binding Node natif vers SQLite. Backend de Mnemo en runtime Node/Bun (voir
`packages/core/src/runtime/node.ts`). Lit `fn.length` pour inférer l'arité des
fonctions SQL — d'où le helper `makeFixedArity` qui repose sur
`Object.defineProperty`. Voir aussi : *Backend*, *Multi-runtime*, *sql.js*.

### **Backend (BackendDatabase)**
Interface abstraite (`packages/core/src/db.ts`) qu'implémentent les deux runtimes
SQLite (`NodeBackend` via better-sqlite3, `BrowserBackend` via sql.js). Surface
minimale : `exec`, `prepare`, `registerFunction`, `transaction`, `serialize`,
`close`. Identique d'un runtime à l'autre — c'est le contrat qui rend la
classe `MnemoDatabase` portable. Voir aussi : *Multi-runtime*, *MnemoDatabase*.

### **BLOB (encoding embedding)**
Encodage d'un `Float32Array` en bytes pour stockage en colonne SQLite BLOB.
Little-endian, IEEE-754 32 bits, pas de header ni de length prefix, taille =
`dim × 4` octets. Spec : [ADR-0004](./ADR/0004-embeddings-storage-format.md).
Manipulé via `packEmbedding(vec) → Uint8Array` et
`unpackEmbedding(blob, dim) → Float32Array`.

### **Brand type (Brand)**
Pattern TypeScript pour créer un alias nominal sur un type primitif, empêchant
les confusions au passage de paramètres. Mnemo brand `EntityUuid`, `EpisodeUuid`,
`FactUuid`, `AgentName` comme `string & { readonly __brand: 'EntityUuid' }` —
ainsi une fonction qui attend un `EntityUuid` refuse un `string` nu.

---

## C

### **Cahier des charges (CDC)**
Document de spécification complète, vit à `docs/CDC.md`. Source de vérité pour
le périmètre, l'architecture, les milestones et les anti-objectifs. Toute
contradiction entre code et CDC doit être tranchée par un ADR.

### **Changesets**
Outil de release (`@changesets/cli`) configuré dans `.changeset/`. Les cinq
packages publiables (`@giid/lain-mnemo`, `-client`, `-embeddings`,
`-inspector`, `mnemo`) sont **linked** : ils sortent toujours avec le même
numéro de version pour cohérence d'écosystème.

### **Confidence**
Score réel `[0, 1]` attaché à un épisode (`episodes.confidence`) ou un fact
(`facts.confidence`). Reflète la certitude de l'agent au moment de l'écriture.
Sur reinforce, la confidence d'un fact est bumpée de `+0.05` plafonné à `1.0`.
Voir aussi : *Reinforce*, *Decay*.

### **Conventional Commits**
Format strict des messages de commit : `type(scope): summary`. Types autorisés :
`feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`,
`chore`, `revert`. Scopes courants : `core`, `client`, `cli`, `inspector`,
`embeddings`, `docs`, `repo`, `lain`. Voir `CONTRIBUTING.md`.

### **Contradiction**
Conflit explicite entre deux facts incompatibles, matérialisé dans la table
`contradictions`. Stocke `fact_a_id`, `fact_b_id`, `detected_at`, `resolution`
(`a_wins` | `b_wins` | `both_valid` | `unresolved`) et `resolved_by`. La
résolution se fait via `memory.contradict(a, b, { resolution })` côté client
ou `mnemo contradict <a> <b> --resolution=...` en CLI. Side-effects par
résolution dans [ADR-0005](./ADR/0005-contradiction-model.md).

### **Corepack**
Mécanisme bundlé avec Node ≥ 16 qui résout la version exacte du package
manager déclarée dans `packageManager` (`pnpm@9.15.0`). Mnemo l'utilise pour
garantir que `pnpm` est disponible sur toute machine ayant Node installé, sans
installation globale séparée.

### **Cosine similarity (`cosine_sim`)**
Mesure de similarité entre deux vecteurs `[-1, 1]` : `dot(a, b) / (|a| · |b|)`.
Enregistrée comme **fonction SQL utilisateur** dans les deux backends Mnemo
(better-sqlite3 et sql.js), nommée `cosine_sim(a BLOB, b BLOB) → REAL`. Cœur
du moteur de recall — exécutée côté SQLite, jamais côté JS (zéro round-trip
par candidat). Voir aussi : *Recall*, *Embedding*.

---

## D

### **Decay score**
Champ `facts.decay_score` `[0, 1]` reflétant l'érosion temporelle de la
confiance dans un fact non réutilisé. Reset à `1.0` lors d'un reinforce. La
logique de décroissance automatique (trigger ou job planifié) sera livrée en
v1.1 ; en v0 le champ existe mais n'est pas mis à jour automatiquement.

### **Dim (embedding dimension)**
Nombre de composantes d'un vecteur d'embedding. Fixé par fichier `.mnemo`
(`mnemo_meta.embedding_dim`) et **immuable** une fois la base initialisée.
Défaut : `768` (`nomic-embed-text`). Toute écriture d'un vecteur de dim
différente lève `MnemoError('EMBEDDING_DIM_MISMATCH')`. Voir aussi : *BLOB*.

---

## E

### **Embedding**
Représentation vectorielle dense d'un texte, produite par un *adapter*. Toujours
un `Float32Array` (jamais `number[]` — économise une allocation au pack). Voir
aussi : *Adapter*, *BLOB*, *Dim*.

### **Entity**
Première couche du modèle mémoire (`entities`). Tout ce dont l'IA garde des
faits : personne, lieu, concept, projet, système. Clé naturelle :
`(name, kind)`. `kind` défaut = `'concept'`. Idempotent à l'upsert. Référence
canonique : *EntityRow*.

### **EntityHandle**
Classe client (`packages/client/src/index.ts`) retournée par `memory.entity(name)`.
Wrapper ergonomique exposant `.uuid`, `.name`, `.facts(opts)`, `.episodes(opts)`,
`.assert(predicate, value)`. C'est l'objet idiomatique pour piloter une entité
en chaîne fluent.

### **Episode**
Deuxième couche du modèle mémoire (`episodes`). Observation datée, immuable,
attribuée à un agent. Champs : `occurred_at`, `recorded_at`, `agent`, `actor`,
`content`, `embedding`, `confidence`, `source_ref`, `metadata`. C'est la couche
la plus brute — facts et contradictions en sont dérivés par consolidation.

### **EmbeddingAdapter**
Voir *Adapter*.

### **ESM (ECMAScript Modules)**
Format de module utilisé partout dans Mnemo (`"type": "module"`). Pas de
`require`. Les imports utilisent l'extension `.js` même pour les fichiers
`.ts` (NodeNext). Tous les bundles tsup sortent ESM + CJS, mais le source est
ESM-only.

---

## F

### **Fact**
Troisième couche du modèle mémoire (`facts`). Affirmation sémantique consolidée
de la forme `(entity, predicate, value)`. Mutable, versionné via
`facts.parent_id` + `revision`. Carry un `support_count`, `confidence`,
`decay_score`, `status`. Voir aussi : *Predicate*, *Value*, *Reinforce*,
*Retire*, *Forget*.

### **FactHandle**
Classe client (`packages/client/src/index.ts`) retournée par `memory.fact(uuid)`.
Expose `.uuid`, `.status`, `.row`, `.provenance()`, `.entity()`, `.refresh()`.

### **File-first**
Principe directeur #1 du CDC. La source de vérité est toujours **un fichier
`.mnemo` portable**. Pas de dépendance à un service externe pour fonctionner.
Conséquence : tout export/import, tout sync, tout cloud passe par une couche
au-dessus — jamais en remplacement. Voir aussi : *Local-first*, *Memory-as-a-File*.

### **Forget (forgetFact)**
Soft-delete à la demande de l'utilisateur. Change `facts.status` à `'forgotten'`,
logge une row de provenance `forget`. Le fact reste en base pour audit — il
n'est jamais effacé physiquement (`purge` fera ça en v1.5). Voir aussi :
*Retire*, *Contradict*.

---

## L

### **Lain**
Famille de packages GIID pour les systèmes **L**ocal **A**I **N**ative. Mnemo
est son **premier module publié**, posant les conventions (file-first,
TypeScript strict, ESM, AGPL/MIT split, `<module>_meta` table) que tous les
futurs modules suivront. Voir aussi : *lain_family*, *@giid/lain-\**.

### **lain_family (magic header)**
Clé obligatoire dans `mnemo_meta`. Vaut toujours `'@giid/lain-mnemo'` pour un
fichier Mnemo. À l'ouverture, le SDK refuse un fichier dont le `lain_family`
diffère du sien (lève `MnemoError('LAIN_FAMILY_MISMATCH')`). Empêche d'ouvrir
par erreur un fichier `lain-vault` avec la CLI Mnemo. Spec : ADR-0003.

### **Licensing split (AGPL / MIT)**
Convention de famille Lain : **moteur en AGPL**, **clients/CLI/UI en MIT**. La
limite passe au **package boundary**, jamais à l'intérieur d'un package, pour
que l'audit légal soit trivial. Documenté dans les sections `SCOPE` des
fichiers `LICENSE` et `LICENSE-MIT`.

### **Local-first**
Principe directeur #2 du CDC. Tout fonctionne sans connexion. Les embeddings
sont calculés en local (Ollama). Le cloud sync est optionnel et explicite.
Voir aussi : *File-first*, *Ollama*.

---

## M

### **Magic header**
Voir *lain_family*.

### **Memory-as-a-File**
Slogan résumant la promesse Mnemo : la mémoire d'un agent est **un fichier**
que l'utilisateur peut ouvrir dans DB Browser, versionner dans git, encrypter
avec `age`/`gpg`, transporter sur clé USB. C'est ce qui différencie Mnemo de
mem0, Letta, ChromaDB serveur, LangChain Memory.

### **MIT**
Licence des packages satellites (`@giid/lain-mnemo-client`,
`@giid/lain-mnemo-embeddings`, `mnemo`, `@giid/lain-mnemo-inspector`,
`@giid/mnemo-docs`, `@giid/mnemo-playground`). Permet l'intégration dans
n'importe quel produit, y compris propriétaire.

### **MnemoDatabase**
Classe de bas niveau (`packages/core/src/db.ts`), wrap un `BackendDatabase` et
expose `meta`, `exec`, `prepare`, `transaction`, `serialize`,
`registerFunction`, `close`. C'est la classe que les CRUD modules
(`entities.ts`, `episodes.ts`, etc.) consomment. **Les utilisateurs finaux
n'y touchent pas** — ils passent par la classe `Mnemo` du client SDK.

### **MnemoError**
Classe d'erreur typée unique exportée par `@giid/lain-mnemo`. Carry un champ
`code: MnemoErrorCode` (un des 11 codes : `LAIN_FAMILY_MISMATCH`,
`SCHEMA_MISMATCH`, `EMBEDDING_DIM_MISMATCH`, `EMBEDDINGS_UNAVAILABLE`,
`INVALID_FILE`, `NOT_A_MNEMO_FILE`, `CONTRADICTION_UNRESOLVED`,
`INVALID_ARGUMENT`, `SQL_ERROR`, `UNSUPPORTED_RUNTIME`, `INTERNAL_ERROR`).
Branchez sur `err.code`, jamais sur `err.message`.

### **mnemo_meta**
Table SQLite obligatoire dans tout fichier `.mnemo`, contenant le **magic
header** (`lain_family`) + la version de schéma + le modèle d'embedding +
la dimension + la date de création + la version du SDK. Lue à chaque
`open()` pour validation. Spec : [ADR-0003](./ADR/0003-schema-versioning.md).

### **Multi-runtime**
Principe directeur #3 du CDC. Le même code source compile en bundles Node,
Bun, browser, Deno via la `exports` map de package.json. Choix du backend
SQLite (better-sqlite3 vs sql.js) au moment de la résolution d'export. Voir
aussi : *Backend*, [ADR-0002](./ADR/0002-multi-runtime-strategy.md).

---

## O

### **Ollama**
Daemon HTTP local servant des modèles LLM open-source. Endpoint
`POST /api/embeddings` consommé par `OllamaAdapter`. Défaut : `nomic-embed-text`
(768 dim). C'est l'adapter recommandé et le défaut implicite — il préserve la
promesse local-first.

---

## P

### **Pack / Unpack (embedding)**
Sérialisation/désérialisation `Float32Array` ⇄ `Uint8Array` pour le stockage
BLOB. `packEmbedding(vec)` = view sans allocation sur le buffer sous-jacent.
`unpackEmbedding(blob, dim)` = copie alignée puis view `Float32Array`. Voir
aussi : *BLOB*.

### **Pnpm workspaces**
Mode multi-package de pnpm, déclaré dans `pnpm-workspace.yaml`. Les
inter-deps utilisent la spec `workspace:*` pour pointer vers la version
locale sans publish intermédiaire.

### **Predicate**
Champ `facts.predicate`. Nom du verbe/relation : `prefers`, `lives_in`,
`works_at`, `believes`, `dislikes`, etc. Pas d'ontologie imposée par Mnemo —
chaque équipe définit son vocabulaire. La normalisation est laissée à la
couche client.

### **Purge**
Hard-delete d'un fact (`memory.purge(uuid)`). **Irréversible.** Différent
de `forget` (soft-delete qui conserve la row). En v1.0.x le cascade FK
supprime aussi la provenance ; v1.1 changera le schéma pour préserver
les orphelines via un trigger tombstone. Spec dans
[ADR-0006](./ADR/0006-purge-and-provenance-preservation.md).

### **Provenance**
Quatrième couche du modèle mémoire (`provenance`). Trace d'audit complète :
chaque mutation d'un fact crée une row qui dit qui a fait quoi quand, et
éventuellement quel épisode l'a déclenché. **Aucun fact n'est jamais créé,
renforcé, retiré ou oublié sans une row provenance** — c'est le contrat qui
fait l'auditabilité de Mnemo. Opérations possibles : `create`, `reinforce`,
`contradict`, `retire`, `forget`, `fork`, `merge`.

---

## R

### **Recall (memory.recall)**
Verbe pour interroger la mémoire par sémantique. Embed la query → SQL hybride
combinant `cosine_sim` + filtres structurels (entity, agent, actor, since,
until, status). Implémenté par `recallEpisodes` / `recallFacts` côté core,
`memory.recall(query, opts)` côté client. p95 mesuré : 5 ms sur 1k, 60 ms
sur 10k — voir [`docs/performance-benchmarks.md`](./performance-benchmarks.md).
Voir aussi : *cosine_sim*, *Threshold*.

### **Reinforce**
Comportement de `insertFact` quand le même triplet `(entity, predicate, value)`
est inséré une deuxième fois sur un fact actif : `support_count++`, `last_seen`
mis à jour, `confidence += 0.05` plafonné à 1, `decay_score` reset à 1.0,
nouvelle row provenance `reinforce`. C'est ainsi qu'un fait fréquemment
confirmé monte naturellement en confiance.

### **Remember (memory.remember)**
Verbe pour écrire dans la mémoire. Embed le contenu → insert episode →
optionnellement (si `extract` fourni) upsert entity + insert/reinforce fact
+ logge provenance liée à l'épisode. Cœur du flow d'écriture.

### **Retire**
Soft-delete d'un fact sans contradiction (juste "plus pertinent"). Change le
status à `'retired'`, logge une row provenance `retire`. Idempotent. Voir
aussi : *Forget*, *Contradict*.

### **Runtime**
Une des quatre familles supportées : `'node'`, `'bun'`, `'deno'`, `'browser'`.
Détectée par `detectRuntime()` (`packages/core/src/runtime/detect.ts`). Pas
utilisé pour switcher de backend (la `exports` map s'en charge), mais utile
pour télémetrie et messages d'erreur. Voir aussi : *Multi-runtime*, *Backend*.

---

## S

### **Schema version (schema_version)**
Clé `mnemo_meta.schema_version`, valeur semver. Validée à l'`open()` selon
[ADR-0003](./ADR/0003-schema-versioning.md) : major mismatch ou minor
file > SDK → `MnemoError('SCHEMA_MISMATCH')` ; minor file < SDK toléré
(forward-only) ; patch silencieux. Migrations dans
`packages/core/src/migrations/NNNN-description.sql`.

### **Semver (Semantic Versioning)**
Format `MAJOR.MINOR.PATCH`. Mnemo l'utilise pour le numéro de schéma ET pour
les versions de packages (linked via Changesets). Spec : ADR-0003.

### **Source ref (source_ref)**
Pointeur libre vers la source d'un épisode : URL, chat id, document id,
ticket. Stocké dans `episodes.source_ref`. Pas indexé par défaut — c'est
informatif, pas requêtable rapidement.

### **sql.js**
Build WebAssembly de SQLite. Backend de Mnemo en runtime browser (`packages/core/src/runtime/browser.ts`). API entièrement synchrone après init asynchrone
(chargement du WASM). Voir aussi : *Backend*, *better-sqlite3*.

### **SQL Console (Inspector)**
Septième écran du Memory Inspector. Permet d'exécuter du SQL **SELECT /
WITH / PRAGMA uniquement** (les writes sont rejetés au niveau API). Quatre
exemples pré-chargés. Voir aussi : *Inspector*.

### **sql template tag (memory.sql)**
`memory.sql\`SELECT … WHERE x = ${value}\`` — tagged template qui convertit
automatiquement chaque `${...}` en placeholder `?`. Rend l'injection SQL
structurellement impossible : la seule façon d'injecter une valeur dynamique
est via `${...}`, jamais par concaténation. Spec dans CDC §4 + §9.

### **Support count (support_count)**
Champ `facts.support_count`. Compteur du nombre d'épisodes (ou de
reinforcements) appuyant un fact. Démarrage à 1 au create. Bumpé sur chaque
reinforce. Utilisé pour ranger les résultats dans la vue
`v_fact_with_provenance`.

### **Status (fact status)**
Une des quatre valeurs : `'active'` | `'contradicted'` | `'retired'` |
`'forgotten'`. Défaut : `'active'`. Recall filtre par défaut sur `'active'` ;
passer `status: '*'` pour tout voir.

---

## T

### **Threshold**
Borne basse de similarité cosinus acceptée par `recall()`. Défaut : `0` (pas
de filtre). Typique : `0.7` pour ne retenir que les vrais voisins. En dessous
de `0.5` les résultats sont souvent du bruit.

### **Tsup**
Bundler basé sur esbuild + rollup-plugin-dts. Utilisé pour tous les packages
publiables. Produit ESM + CJS + types `.d.ts` à partir d'un seul source TS.

### **Turbo (Turborepo)**
Orchestrateur monorepo de Vercel. Pilote les scripts `build`, `test`, `dev`,
etc. via `turbo.json` avec cache local + remote. Branche les builds inter-deps
(le client attend que le core build avant de typecheck).

---

## U

### **UUIDv7**
Identifiant unique 128 bits **time-ordered** (RFC 9562). Mnemo l'utilise pour
`entities.uuid`, `episodes.uuid`, `facts.uuid` afin que les indexes SQLite
restent locality-friendly sous charge. Préféré à UUIDv4 (random pur) pour
cette raison. Générateurs typés : `newEntityUuid()`, `newEpisodeUuid()`,
`newFactUuid()`.

### **Upsert (upsertEntity)**
Pattern "insert or get". `upsertEntity({ name, kind })` retourne l'entité
existante si `(name, kind)` est connu, sinon en crée une. Idempotent —
appeler 10 fois retourne 10 fois la même row.

### **Inspector (Memory Inspector)**
SPA React 19 + Vite servie par un serveur HTTP Node natif intégré au CLI
(`mnemo inspect`). Sept écrans en lecture seule : Dashboard, Entities,
Episodes, Facts, Contradictions, Audit Trail, SQL Console. Voir
[`docs/inspector-guide.md`](./inspector-guide.md).

### **Import (Mnemo.import)**
Static `Mnemo.import(bytes, opts)`. Reconstruit une instance Mnemo à partir
d'un buffer (résultat précédent d'un `memory.export()`). Côté Node, passe
par un fichier temporaire (limitation better-sqlite3) nettoyé au `.close()`.

### **History (fact.history)**
Méthode `FactHandle.history()` qui remonte la chaîne `parent_id` d'un fact
jusqu'à la racine, retourne toutes les révisions oldest-first. En v0.x la
chaîne est de longueur 1 (pas encore d'auto-versioning). Le contrat est en
place pour quand le consolidator livrera en v1.1.

---

## V

### **Value**
Champ `facts.value`. Membre de droite d'un triplet. Texte libre. C'est ce
qui est embeddé dans `facts.value_embedding` pour permettre la recherche
sémantique sur facts (`recallFacts`).

### **Vector search (hybrid)**
Stratégie de recall combinant **recherche sémantique** (`cosine_sim` sur
embeddings) et **filtres structurels** (entity, agent, actor, time window).
Implémenté en une seule passe SQL via une CTE — pas de séparation
vector store / metadata store. C'est l'avantage architectural majeur du
choix "SQLite + colonnes BLOB" vs un vector DB dédié.

### **Vitest**
Framework de test. ESM-natif, compat browser via happy-dom. Tous les
packages testables ont un `vitest.config.ts` (sauf cli/embeddings/client
qui prennent les defaults). `--passWithNoTests` activé pour les packages
encore au scaffold.

---

## @ (alphabétique fin)

### **@giid/lain-\***
Préfixe npm de tous les packages de la famille Lain. Convention : tout
sous-package d'un module Lain s'appelle `@giid/lain-<module>-<extension>`.
Exemples Mnemo : `@giid/lain-mnemo-client`, `@giid/lain-mnemo-embeddings`,
`@giid/lain-mnemo-inspector`. La seule exception est le binaire CLI
(`mnemo`, pas `@giid/lain-mnemo-cli`) — un binaire global mérite un nom court.

### **`.mnemo`**
Extension de fichier des bases de données Mnemo. Un `.mnemo` est **un fichier
SQLite standard** (pas de format propriétaire) avec le schéma canonique +
`mnemo_meta.lain_family = '@giid/lain-mnemo'`. Ouvrable dans DB Browser,
sqlite3 CLI, DataGrip, n'importe quel outil SQLite.

---

## Termes à ne PAS confondre

| ❌ Mal | ✅ Bien | Pourquoi |
|---|---|---|
| `Mneme`, `Mnémo`, `MNEMO`, `mNemo` | `Mnemo` | Capitale initiale, sans accent. Casse stable partout. |
| `vector store` | *mémoire hybride* / *layered memory* | Mnemo n'est pas un vector store — c'est une mémoire structurée *avec* vecteurs. |
| `RAG` | *couche mémoire* | Mnemo vit **en-dessous** du RAG, pas à la place. Une chaîne RAG peut puiser dans Mnemo. |
| `database` (côté user) | *file*, *memory* | Le mot "database" pousse les gens vers "service". On dit "memory file" ou "your memory". |
| Stocker un embedding en JSON | Stocker en BLOB | JSON = 3× plus gros, 10-30× plus lent à parser. |
| `mnemo.dev` dans la doc/code | `mnemo.giid.fr` | Le `.dev` est défensif uniquement, 301 vers le canonique. Jamais cité côté user. |

---

## Voir aussi

- [`CDC.md`](./CDC.md) — Cahier des charges complet.
- [`ADR/`](./ADR/) — Architecture Decision Records.
- [`../CLAUDE.md`](../CLAUDE.md) — Guide opérationnel pour Claude Code.
- [`../CONTRIBUTING.md`](../CONTRIBUTING.md) — Workflow contributeur.
- [`../README.md`](../README.md) — Pitch + quickstart.

---

*Glossaire maintenu par Grégory Lucry / GIID. Dernière mise à jour : 2026-05-23.*
*Famille : `@giid/lain-*` — Local AI Native.*
