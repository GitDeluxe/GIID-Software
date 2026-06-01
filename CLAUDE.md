# CLAUDE.md — Instructions pour Claude Code

> Ce fichier guide l'agent Claude Code sur le projet **Mnemo**.
> Il est lu automatiquement à chaque session.
> Le CDC complet vit dans `docs/CDC.md`. Ce fichier-ci est opérationnel.

---

## 🎯 Le projet en une phrase

**Mnemo** (`@giid/lain-mnemo`) est une mémoire pour IA stockée comme un fichier SQLite local, hybride relationnel + vectoriel, avec audit et provenance complète. C'est le **premier module publié** de la famille `@giid/lain-*` — la stack **L**ocal **AI** **N**ative de GIID.

---

## 🧭 Boussole de décision

Quand tu hésites sur un choix d'implémentation, applique cet ordre de priorité **strict** :

1. **Souveraineté utilisateur** > convenance développeur
2. **Lisibilité** > performance prématurée
3. **Types stricts** > flexibilité runtime
4. **Tests** > vélocité
5. **Documentation** > "le code parle de lui-même"
6. **Cohérence avec la famille Lain** > optimisations ponctuelles

Si tu dois faire un trade-off, explicite-le dans la PR.

---

## 🏷️ Naming — référence rapide

Tu **dois** utiliser ces noms tels quels, partout dans le code, la doc, les commits :

| Élément | Nom exact |
|--------|-----------|
| Produit (marketing, titres, intros) | **Mnemo** |
| Tagline | *The AI memory you actually own.* |
| Famille | `@giid/lain-*` |
| Package npm core | `@giid/lain-mnemo` |
| Package npm client SDK | `@giid/lain-mnemo-client` |
| Package npm embeddings | `@giid/lain-mnemo-embeddings` |
| Package npm inspector | `@giid/lain-mnemo-inspector` |
| Binaire CLI | `mnemo` |
| Extension de fichier | `.mnemo` |
| Site canonique | `mnemo.giid.fr` |
| Domaine défensif (jamais cité côté user) | `mnemo.dev` (301 → canonique) |
| Repo GitHub | `github.com/giid-fr/mnemo` |
| Classe principale exposée | `Mnemo` |
| Classe d'erreur | `MnemoError` |

**Cas et style** :
- Le **produit** s'écrit `Mnemo` (capitale initiale, sans italique sauf citation).
- Les **packages** s'écrivent toujours en monospace avec backticks : `@giid/lain-mnemo`.
- Le **binaire CLI** et l'**extension de fichier** s'écrivent en minuscules.
- **Jamais** `Mneme`, `Mnémo`, `Mnèmo`, `MNEMO`, `mNemo`. Toujours `Mnemo`.

**URLs canoniques** (à utiliser dans tout code et toute doc) :
- Site : `https://mnemo.giid.fr`
- Docs : `https://mnemo.giid.fr/docs`
- Playground : `https://mnemo.giid.fr/playground`
- Repo : `https://github.com/giid-fr/mnemo`

Le domaine `mnemo.dev` est **invisible côté utilisateur** — il existe uniquement comme assurance défensive et redirige (301) vers `mnemo.giid.fr`. Ne **jamais** le citer dans le README, la doc publique, les commits, les posts marketing. Le mentionner uniquement dans la doc d'infrastructure interne.

---

## 📁 Structure du repo

```
mnemo/
├── CLAUDE.md                  ← tu es ici
├── README.md
├── LICENSE                    AGPL-3.0
├── LICENSE-MIT                pour packages MIT
├── package.json               racine (pnpm workspace)
├── pnpm-workspace.yaml
├── turbo.json
├── biome.json
├── tsconfig.base.json
├── .github/workflows/         CI
│
├── packages/
│   ├── core/                  @giid/lain-mnemo (AGPL)
│   │   ├── src/
│   │   │   ├── index.ts
│   │   │   ├── schema.sql     ← schéma canonique
│   │   │   ├── db.ts          ← ouverture/fermeture
│   │   │   ├── episodes.ts
│   │   │   ├── facts.ts
│   │   │   ├── entities.ts
│   │   │   ├── provenance.ts
│   │   │   ├── embeddings.ts
│   │   │   ├── triggers.ts
│   │   │   └── runtime/
│   │   │       ├── node.ts    ← better-sqlite3
│   │   │       └── browser.ts ← sql.js
│   │   └── tests/
│   │
│   ├── client/                @giid/lain-mnemo-client (MIT)
│   ├── embeddings/            @giid/lain-mnemo-embeddings (MIT)
│   ├── cli/                   mnemo (MIT)
│   └── inspector/             @giid/lain-mnemo-inspector (MIT)
│
├── apps/
│   ├── docs/                  site Astro Starlight
│   └── playground/            démo Vite + sql.js
│
└── docs/
    ├── CDC.md                 ← cahier des charges complet
    ├── ADR/                   Architecture Decision Records
    └── benchmarks/
```

---

## 🌐 La famille Lain — règles d'écosystème

Mnemo est le **premier module publié** de `@giid/lain-*`. Cela impose des responsabilités :

1. **Les conventions posées ici seront répliquées** dans `@giid/lain-bus`, `@giid/lain-agent`, etc. Si tu changes une convention, anticipe que tous les futurs modules la suivront.
2. **Toujours mentionner la famille** dans les README et docs (footer discret, badge, ou section "About Lain").
3. **Préfixage cohérent** : tout sous-package destiné à étendre Mnemo doit s'appeler `@giid/lain-mnemo-<extension>`.
4. **Pas de couplage** : Mnemo doit fonctionner **indépendamment**. Pas de dépendance à un futur `@giid/lain-bus` ou autre, même si pratique.
5. **Interopérabilité** : prévoir une convention d'événements/hooks que les futurs modules Lain pourront consommer (à formaliser dans une ADR).

---

## ⚙️ Commandes essentielles

```bash
# Installation
pnpm install

# Dev mode (tous les packages en watch)
pnpm dev

# Build tout
pnpm build

# Tests
pnpm test                              # tous les tests
pnpm test --filter @giid/lain-mnemo    # un seul package
pnpm test:browser                      # tests navigateur (Playwright)
pnpm test:node                         # tests Node uniquement

# Lint + format
pnpm check                             # Biome check
pnpm fix                               # Biome auto-fix

# Benchmarks
pnpm bench

# Démarrer Ollama localement (requis pour tests embeddings)
ollama serve
ollama pull nomic-embed-text

# Tester le CLI en dev
pnpm --filter mnemo dev -- init ./test.mnemo
```

---

## 🧪 Approche test-first

**Toute nouvelle fonctionnalité publique doit avoir un test AVANT le code.**

Exemple de workflow :

1. Tu lis l'issue ou la demande
2. Tu écris le test (rouge)
3. Tu écris le minimum de code pour le faire passer (vert)
4. Tu refactores (toujours vert)
5. Tu commit en deux temps : `test:` puis `feat:`

**Sauf** pour : tweaks UI, ajustements de copy, fixes typos — pas besoin de test ajouté.

---

## ✍️ Conventions de code

### TypeScript

- **strict: true** partout, `noUncheckedIndexedAccess: true`
- **Pas de `any` exporté.** Si tu dois en utiliser en interne, commente pourquoi.
- **Pas de `as` cast** sauf justifié par un commentaire `// SAFETY: ...`
- **Préférer les types nominaux** via brand types pour les UUIDs, IDs, etc.

```typescript
type EntityUuid = string & { readonly __brand: 'EntityUuid' };
```

- **Imports** : Biome ordonne automatiquement. Ne pas réordonner manuellement.

### Naming

- **Fichiers** : kebab-case (`episode-store.ts`)
- **Classes** : PascalCase (`Mnemo`, `MnemoDatabase`)
- **Fonctions/variables** : camelCase
- **Constantes** : SCREAMING_SNAKE_CASE
- **Types** : PascalCase, **pas de préfixe `I`**

### Erreurs

Toujours typer les erreurs. Pas de `throw new Error('something')` générique.

```typescript
export class MnemoError extends Error {
  constructor(
    public readonly code: MnemoErrorCode,
    message: string,
    public readonly cause?: unknown,
  ) { super(message); }
}

export type MnemoErrorCode =
  | 'INVALID_FILE'
  | 'SCHEMA_MISMATCH'
  | 'EMBEDDINGS_UNAVAILABLE'
  | 'CONTRADICTION_UNRESOLVED'
  | 'LAIN_FAMILY_MISMATCH'  // fichier .mnemo non reconnu comme Lain
  | ...;
```

### SQL

- **Toujours** utiliser des statements préparés
- **Jamais** de string concat pour des valeurs dynamiques
- Les requêtes longues vivent dans des fichiers `.sql` à part, chargés via `import`
- Les migrations sont dans `packages/core/src/migrations/NNNN-description.sql`
- La table de méta s'appelle `mnemo_meta`. Elle contient toujours `lain_family = '@giid/lain-mnemo'`.

---

## 🌳 Conventions Git

### Commits

Format **Conventional Commits** strict :

```
type(scope): summary

[corps optionnel]

[footer optionnel]
```

Types autorisés : `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`

Scopes habituels : `core`, `client`, `cli`, `inspector`, `embeddings`, `docs`, `repo`, `lain` (pour ce qui touche aux conventions inter-modules)

Exemples :
- `feat(core): add cosine_sim SQL function`
- `fix(cli): handle missing .mnemo file gracefully`
- `docs(api): document recall() threshold parameter`
- `chore(lain): formalize interop convention in ADR-0007`

### Branches

- `main` — toujours déployable, protégée
- `feat/...` — features
- `fix/...` — bugs
- `docs/...` — doc-only
- `experiment/...` — explorations non-mergées par défaut

### PRs

Chaque PR doit avoir :
- Une description liée à l'issue
- Les tests qui couvrent le changement
- Un changelog entry si user-facing
- Une mise à jour de doc si l'API publique change

**Pas de PR géante.** Si tu approches +500 lignes hors tests/lockfile, découpe.

---

## 🧠 Décisions d'architecture (ADRs)

Quand tu fais un choix architectural non-trivial, crée un ADR dans `docs/ADR/NNNN-titre.md` :

```markdown
# ADR-NNNN : Titre

**Date** : 2026-MM-DD
**Status** : Proposed | Accepted | Deprecated | Superseded
**Impact Lain** : Local | Famille (si la décision pose une convention pour tous les futurs modules @giid/lain-*)

## Contexte
...

## Décision
...

## Alternatives considérées
...

## Conséquences
...
```

Les ADRs en cours doivent être discutées avant merge. Les ADRs avec **Impact Lain = Famille** ont un seuil de validation plus strict (Grégory doit valider explicitement).

---

## 🔬 Gestion des embeddings

- **Par défaut** : Ollama avec `nomic-embed-text` (768d), endpoint `http://localhost:11434`
- **Format de stockage** : `Float32Array` sérialisé en `BLOB` SQLite
- **Cache** : `entity_id + content_hash` → embedding, pour éviter de re-calculer
- **Batching** : minimum 8, maximum 64 par requête
- **Fallback** : si Ollama indisponible, lever `MnemoError('EMBEDDINGS_UNAVAILABLE')` — ne **jamais** stocker un épisode sans son embedding silencieusement

### Adapteurs supportés v1

1. `OllamaAdapter` (défaut)
2. `OpenAIAdapter` (opt-in, nécessite clé)
3. `MockAdapter` (pour tests)
4. `CustomAdapter` (interface ouverte)

---

## 🏗️ Multi-runtime : règles d'or

Le même code source doit produire des bundles fonctionnels pour Node, Bun et navigateur.

### Règles

1. **Pas d'API spécifique Node** dans `@giid/lain-mnemo` sauf via `runtime/node.ts` (séparé)
2. **Pas de `require`** — ESM partout
3. **`fs`** uniquement dans `runtime/node.ts`
4. **`fetch` global** : disponible partout en 2026, l'utiliser sans polyfill
5. **`Buffer`** : éviter, utiliser `Uint8Array`
6. **Chemins absolus** : ne pas en générer en runtime — laisser l'utilisateur les fournir

### Detection runtime

```typescript
// packages/core/src/runtime/detect.ts
export const runtime: 'node' | 'bun' | 'browser' | 'deno' = detectRuntime();
```

---

## 🚦 Definition of Done

Une feature est "done" quand :

- [ ] Code écrit avec types stricts
- [ ] Tests unitaires passent (coverage maintenu)
- [ ] Tests d'intégration passent si applicable
- [ ] Documentation API à jour (TSDoc)
- [ ] CHANGELOG mis à jour si user-facing
- [ ] Aucun lint warning Biome
- [ ] Aucun TODO/FIXME laissé sans issue tracker
- [ ] PR reviewée (auto-review acceptable en early stage)
- [ ] Naming Lain respecté (`@giid/lain-mnemo*`, `Mnemo`, `.mnemo`)

---

## 🎨 Style éditorial des messages

Pour les messages utilisateur (CLI, erreurs, UI) :

- **Court, précis, actionnable.** Pas de jargon inutile.
- **Anglais** par défaut pour le code et la doc publique
- **Français** acceptable dans `docs/CDC.md`, ADRs internes
- **Ton sobre.** Pas de "🎉 Awesome! Your memory was created! 🚀"
- **Erreurs** : dire ce qui ne va pas + comment réparer

Bon : `mnemo: schema version mismatch (file: 1.2.0, supported: 1.0.0). Run 'mnemo migrate' to upgrade.`

Mauvais : `Error! Something went wrong with the schema 😢`

---

## 🚫 Pièges connus à éviter

1. **Ne pas charger sql.js WASM côté Node** — utiliser better-sqlite3
2. **Ne pas faire de transactions imbriquées** sans `SAVEPOINT`
3. **Ne pas oublier `.close()`** sur la DB en fin de session (memory leak en Node)
4. **Ne pas faire confiance aux dates système** pour l'ordering — utiliser UUIDv7
5. **Ne pas stocker d'embeddings en JSON** (gros, lent à parser) — toujours BLOB
6. **Ne pas exposer l'objet DB brut** aux utilisateurs — toujours via le client SDK
7. **Ne pas oublier les indexes** sur les colonnes filtrées fréquemment
8. **Ne pas écrire "Mneme" ou "Mnémo"** — le nom est **Mnemo**
9. **Ne pas oublier `lain_family` dans `mnemo_meta`** lors de l'init
10. **Ne pas citer `mnemo.dev` publiquement** — URL canonique = `mnemo.giid.fr`, le `.dev` est invisible côté user

---

## 📞 Quand demander confirmation

Tu peux avancer en autonomie sur :
- Refactorings internes
- Ajouts de tests
- Corrections de typos
- Mises à jour de dépendances mineures/patchs
- Ajout de logs / améliorations DX

Tu **dois** demander confirmation avant :
- Tout changement du schéma SQL canonique
- Tout changement de l'API publique (`@giid/lain-mnemo-client`)
- Tout ajout de dépendance lourde (>100kb gzippé)
- Tout changement de licence ou de structure du monorepo
- Tout choix qui contredit le CDC
- **Toute convention qui pourrait impacter les futurs modules `@giid/lain-*`** (ADR avec `Impact Lain = Famille`)

---

## 🌟 Esprit du projet

> *"Mnemo va dans l'histoire de GIID. C'est le premier module publié de la famille `@giid/lain-*`. Il pose les conventions que tous les futurs modules suivront. Code soigné, commits atomiques, PRs propres, docs à jour à chaque feature. On n'est pas pressés, on est précis."*
> — Grégory Lucry, fondateur

Ce projet est un **portfolio statement** ET **un acte fondateur d'écosystème**. Chaque ligne sera lue par des évaluateurs : recruteurs, clients Enterprise, contributeurs open-source potentiels, journalistes tech, et — plus tard — les développeurs qui adopteront `@giid/lain-agent`, `@giid/lain-bus`, etc. La qualité n'est pas négociable.

Si tu hésites entre "vite" et "bien", choisis "bien".

---

*Dernière mise à jour : 2026-05-16*
*Mainteneur : Grégory Lucry — greg@giid.fr*
*Famille : `@giid/lain-*` — Local AI Native*
