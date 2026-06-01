# Mnemo — Cahier des charges

> **Produit** : *Mnemo*
> **Tagline** : *The AI memory you actually own.*
> **Famille** : `@giid/lain-*` — la stack **L**ocal **AI** **N**ative de GIID
> **Site** : `mnemo.giid.fr` (canonique) — `mnemo.dev` réservé en défensif (301 → canonique)
> **Repository** : `github.com/giid-fr/mnemo`
> **License** : AGPL-3.0 (core) + MIT (client SDK)
> **Maintainer** : Grégory Lucry / GIID
> **Status** : v0 — specification phase
> **Target** : v1.0 release in 8 weeks

---

## 0. Pourquoi ce projet existe

La plupart des systèmes de mémoire pour IA (mem0, Letta, ChromaDB serveur, LangChain Memory) sont **soit cloud-locked, soit volatils, soit purement vectoriels, soit non-auditables**. Aucun ne traite la mémoire d'un agent comme **un fichier que l'utilisateur possède réellement** — versionnable, encryptable, transportable, inspectable.

**Mnemo** comble ce vide en combinant trois propriétés qui n'ont jamais été réunies :

1. **Memory-as-a-File** — la mémoire est un fichier SQLite (`.mnemo`) que l'utilisateur peut ouvrir dans DB Browser, versionner dans git, encrypter avec age/gpg, et transporter sur clé USB.
2. **Hybride SQL + vecteurs** — relations structurées (entités, événements, contradictions) **ET** recherche sémantique par embeddings, dans la même base.
3. **Provenance auditable et forkable** — chaque souvenir a une trace de provenance, un score de confiance, un historique de révisions. L'utilisateur peut auditer "pourquoi l'IA croit X" et corriger.

**Cible primaire** : agents IA locaux (OpenClaw, Ollama, BitNet, Claude Code, n8n), développeurs souveraineté-conscients, EdTech, secteurs régulés (santé, juridique, finance).

---

## 0.bis. Mnemo dans l'écosystème Lain

**Lain** est la stack GIID pour les systèmes **L**ocal **AI** **N**ative — des agents IA qui tournent en local, possèdent leurs données, et n'ont pas besoin du cloud pour fonctionner.

Mnemo est le **premier module publié** de cette famille. Il pose la couche **mémoire**. Les modules suivants viendront s'y connecter naturellement :

```
┌─────────────────────────────────────────────────────────────┐
│                   @giid/lain-* ecosystem                     │
│                                                              │
│   ┌─────────────┐    ┌─────────────┐    ┌─────────────┐    │
│   │ lain-mnemo  │◄──►│  lain-bus   │◄──►│ lain-agent  │    │
│   │  (memory)   │    │  (events)   │    │ (orchestrate)│   │
│   └─────────────┘    └─────────────┘    └─────────────┘    │
│         │                                       │           │
│         ▼                                       ▼           │
│   ┌─────────────┐                        ┌─────────────┐   │
│   │ lain-vault  │                        │ lain-forge  │   │
│   │ (secrets)   │                        │  (tools)    │   │
│   └─────────────┘                        └─────────────┘   │
│                                                              │
│       All file-first. All local-first. All AGPL/MIT.        │
└─────────────────────────────────────────────────────────────┘

  Sous-domaines prévus (sur giid.fr) :
    mnemo.giid.fr  ← v1.0 (ce projet)
    lain.giid.fr   ← hub de la famille
    bus.giid.fr    ← futur
    agent.giid.fr  ← futur
    vault.giid.fr  ← futur
    forge.giid.fr  ← futur
```

**Promesse de la famille Lain** : tout module Lain stocke ses données dans des fichiers que l'utilisateur possède, fonctionne offline par défaut, et s'interopère avec les autres modules via des conventions explicites (pas de magie cachée).

> *"Lain is GIID's stack for Local AI Native systems. Mnemo is its memory layer — a file you own, not a service you rent."*

Le naming des packages reflète cette parenté : `@giid/lain-mnemo`, `@giid/lain-mnemo-client`, et plus tard `@giid/lain-bus`, `@giid/lain-agent`, etc.

---

## 1. Principes directeurs (non-négociables)

| # | Principe | Implication concrète |
|---|----------|---------------------|
| 1 | **Fichier-first** | La source de vérité est toujours un fichier `.mnemo` portable. Aucune dépendance à un service externe pour fonctionner. |
| 2 | **Local-first** | Tout fonctionne sans connexion. Les embeddings sont calculés en local (Ollama). Le cloud sync est optionnel. |
| 3 | **Multi-runtime** | Le même code doit tourner dans Node.js, navigateur, Bun, Deno, Electron, Tauri. Une seule API. |
| 4 | **Auditable** | Aucun souvenir n'est créé sans trace de provenance. L'utilisateur doit toujours pouvoir répondre "d'où vient cette info ?". |
| 5 | **TypeScript-first** | Types stricts, autocomplete partout, zéro `any` exporté. |
| 6 | **Zero-magic** | Pas de side-effects cachés. Toute opération qui écrit en mémoire est explicite et journalisée. |
| 7 | **Open-source AGPL** | Le cœur reste libre. Pas de "open-core" trompeur. |
| 8 | **Lain-compatible** | Toute nouvelle fonctionnalité doit respecter les conventions de la famille `@giid/lain-*` (fichier-first, types stricts, ESM, etc.). |

---

## 2. Architecture globale

```
┌─────────────────────────────────────────────────────────────┐
│                  mnemo (monorepo pnpm)                       │
│                  github.com/giid-fr/mnemo                    │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  packages/                                                   │
│  ├── core/        (@giid/lain-mnemo)            AGPL-3.0    │
│  │   └── moteur SQL + vecteurs + provenance                  │
│  │                                                           │
│  ├── client/      (@giid/lain-mnemo-client)     MIT         │
│  │   └── SDK fluent API, façade publique                     │
│  │                                                           │
│  ├── embeddings/  (@giid/lain-mnemo-embeddings) MIT         │
│  │   └── adapteurs Ollama, OpenAI, custom                    │
│  │                                                           │
│  ├── cli/         (mnemo CLI)                   MIT         │
│  │   └── init, show, audit, export, fork, merge              │
│  │   └── publié comme `mnemo` (binaire global)               │
│  │                                                           │
│  └── inspector/   (@giid/lain-mnemo-inspector)  MIT         │
│      └── UI web (React) pour explorer un .mnemo              │
│                                                              │
│  apps/                                                       │
│  ├── docs/          (site Astro)        mnemo.giid.fr        │
│  └── playground/    (Vite + sql.js)     démo live            │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

### Stack technique imposé

| Couche | Choix | Raison |
|--------|-------|--------|
| Stockage | **sql.js 1.10+** (browser) / **better-sqlite3 11+** (Node) | Compatibilité fichier SQLite standard |
| Embeddings local | **Ollama** (nomic-embed-text par défaut, 768d) | Local, gratuit, qualité éprouvée |
| Similarité vectorielle | **fonction SQL custom `cosine_sim`** enregistrée | Calcul côté DB, pas de round-trip JS |
| Build | **tsup** (ESM + CJS + .d.ts) | Multi-runtime out of the box |
| Test | **vitest** | Rapide, ESM-natif, compat browser |
| Monorepo | **pnpm workspaces** + **turbo** | Standard industrie |
| CLI | **commander** + **prompts** + **kleur** | Léger, pas de dépendance lourde |
| Inspector UI | **React 19** + **Vite** + **shadcn/ui** + **TanStack Table** | Performances + DX |
| Docs | **Astro Starlight** | SEO + DX dev |
| Lint/format | **Biome** | Rapide, unifié |
| CI | **GitHub Actions** | Matrix Node 20/22 + Bun + browser tests via Playwright |

### Naming résumé

| Élément | Nom |
|--------|-----|
| Produit (marketing) | **Mnemo** |
| Tagline | *The AI memory you actually own.* |
| Site canonique | **mnemo.giid.fr** |
| Domaine défensif (redirect 301) | `mnemo.dev` |
| Repo GitHub | `github.com/giid-fr/mnemo` |
| Package npm core | `@giid/lain-mnemo` |
| Package npm client SDK | `@giid/lain-mnemo-client` |
| Package npm embeddings | `@giid/lain-mnemo-embeddings` |
| Package npm inspector | `@giid/lain-mnemo-inspector` |
| Binaire CLI | `mnemo` |
| Extension de fichier | `.mnemo` |
| Famille | `@giid/lain-*` |

---

## 3. Schéma SQL canonique (v1.0)

```sql
-- ═══════════════════════════════════════════════════════════
-- COUCHE 1 : ENTITÉS (ce dont l'IA a connaissance)
-- ═══════════════════════════════════════════════════════════

CREATE TABLE entities (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  uuid        TEXT UNIQUE NOT NULL,            -- UUIDv7 pour ordering temporel
  name        TEXT NOT NULL,
  kind        TEXT NOT NULL,                   -- person, place, concept, project, etc.
  aliases     TEXT,                            -- JSON array
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(name, kind)
);

CREATE INDEX idx_entities_kind ON entities(kind);
CREATE INDEX idx_entities_uuid ON entities(uuid);

-- ═══════════════════════════════════════════════════════════
-- COUCHE 2 : ÉPISODES (faits datés, bruts, immuables)
-- ═══════════════════════════════════════════════════════════

CREATE TABLE episodes (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  uuid         TEXT UNIQUE NOT NULL,
  occurred_at  TIMESTAMP NOT NULL,
  recorded_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  agent        TEXT NOT NULL,                  -- qui a enregistré (claude-code, openclaw, user, etc.)
  actor        TEXT,                           -- de qui ça parle (peut être null)
  content      TEXT NOT NULL,
  embedding    BLOB,                           -- Float32Array sérialisé (768d nomic)
  confidence   REAL DEFAULT 1.0 CHECK(confidence BETWEEN 0 AND 1),
  source_ref   TEXT,                           -- URL, chat_id, doc_id, etc.
  metadata     TEXT                            -- JSON libre
);

CREATE INDEX idx_episodes_occurred ON episodes(occurred_at);
CREATE INDEX idx_episodes_actor ON episodes(actor);
CREATE INDEX idx_episodes_agent ON episodes(agent);

-- ═══════════════════════════════════════════════════════════
-- COUCHE 3 : FACTS (sémantique consolidée, mutable, versionné)
-- ═══════════════════════════════════════════════════════════

CREATE TABLE facts (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  uuid           TEXT UNIQUE NOT NULL,
  entity_id      INTEGER REFERENCES entities(id) ON DELETE CASCADE,
  predicate      TEXT NOT NULL,                -- "prefers", "lives_in", "works_at", ...
  value          TEXT NOT NULL,
  value_embedding BLOB,
  support_count  INTEGER DEFAULT 1,            -- combien d'épisodes le supportent
  confidence     REAL DEFAULT 1.0,
  first_seen     TIMESTAMP NOT NULL,
  last_seen      TIMESTAMP NOT NULL,
  decay_score    REAL DEFAULT 1.0,             -- décroît avec le temps
  status         TEXT DEFAULT 'active',        -- active, contradicted, retired, forgotten
  revision       INTEGER DEFAULT 1,
  parent_id      INTEGER REFERENCES facts(id), -- pour le versioning
  UNIQUE(entity_id, predicate, value, revision)
);

CREATE INDEX idx_facts_entity ON facts(entity_id);
CREATE INDEX idx_facts_predicate ON facts(predicate);
CREATE INDEX idx_facts_status ON facts(status);
CREATE INDEX idx_facts_decay ON facts(decay_score);

-- ═══════════════════════════════════════════════════════════
-- COUCHE 4 : PROVENANCE (audit trail complet)
-- ═══════════════════════════════════════════════════════════

CREATE TABLE provenance (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  fact_id      INTEGER NOT NULL REFERENCES facts(id) ON DELETE CASCADE,
  episode_id   INTEGER REFERENCES episodes(id),
  operation    TEXT NOT NULL,                  -- create, reinforce, contradict, retire, fork, merge
  agent        TEXT NOT NULL,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  notes        TEXT
);

CREATE INDEX idx_provenance_fact ON provenance(fact_id);
CREATE INDEX idx_provenance_episode ON provenance(episode_id);

-- ═══════════════════════════════════════════════════════════
-- COUCHE 5 : CONTRADICTIONS (gestion explicite des conflits)
-- ═══════════════════════════════════════════════════════════

CREATE TABLE contradictions (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  fact_a_id       INTEGER NOT NULL REFERENCES facts(id),
  fact_b_id       INTEGER NOT NULL REFERENCES facts(id),
  detected_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  resolution      TEXT,                        -- a_wins, b_wins, both_valid, unresolved
  resolved_by     TEXT,                        -- agent ou user
  resolved_at     TIMESTAMP
);

-- ═══════════════════════════════════════════════════════════
-- COUCHE 6 : MÉTADONNÉES DE LA BASE
-- ═══════════════════════════════════════════════════════════

CREATE TABLE mnemo_meta (
  key    TEXT PRIMARY KEY,
  value  TEXT NOT NULL
);

INSERT INTO mnemo_meta VALUES
  ('schema_version', '1.0.0'),
  ('embedding_model', 'nomic-embed-text'),
  ('embedding_dim', '768'),
  ('created_at', CURRENT_TIMESTAMP),
  ('mnemo_version', '__VERSION__'),
  ('lain_family', '@giid/lain-mnemo');

-- ═══════════════════════════════════════════════════════════
-- VUES (lecture confortable)
-- ═══════════════════════════════════════════════════════════

CREATE VIEW v_active_facts AS
SELECT f.*, e.name AS entity_name, e.kind AS entity_kind
FROM facts f
JOIN entities e ON f.entity_id = e.id
WHERE f.status = 'active'
ORDER BY f.confidence DESC, f.decay_score DESC;

CREATE VIEW v_recent_episodes AS
SELECT * FROM episodes
ORDER BY occurred_at DESC
LIMIT 100;

CREATE VIEW v_fact_with_provenance AS
SELECT
  f.uuid AS fact_uuid,
  e.name AS entity,
  f.predicate,
  f.value,
  f.confidence,
  f.support_count,
  GROUP_CONCAT(p.agent || '@' || p.created_at, ' | ') AS provenance_chain
FROM facts f
JOIN entities e ON f.entity_id = e.id
LEFT JOIN provenance p ON p.fact_id = f.id
GROUP BY f.id;

-- ═══════════════════════════════════════════════════════════
-- TRIGGERS (consolidation automatique)
-- ═══════════════════════════════════════════════════════════

-- À détailler dans l'implémentation (consolidation, decay, etc.)
```

### Format de fichier `.mnemo`

Un fichier `.mnemo` est **un fichier SQLite standard** avec ce schéma. Aucune compression ni encryption au niveau du format (séparation des préoccupations — l'encryption se fait via `age`/`gpg` en couche externe). Ouvrable dans DB Browser, sqlite3 CLI, DataGrip, etc.

**Magic header check** : le CLI lit `mnemo_meta.schema_version` ET `mnemo_meta.lain_family` pour valider qu'un fichier est bien une base Mnemo de la famille Lain.

---

## 4. API publique du SDK

```typescript
// @giid/lain-mnemo-client — Fluent API, TypeScript-first

import { Mnemo } from '@giid/lain-mnemo-client';

// ─── Initialisation ────────────────────────────────────────
const memory = await Mnemo.open('./greg.mnemo', {
  embeddings: { provider: 'ollama', model: 'nomic-embed-text', baseUrl: 'http://localhost:11434' },
  agent: 'claude-code',  // qui écrit
});

// ─── Écriture : remember() ─────────────────────────────────
await memory.remember({
  content: 'Geny a parlé de cuisine vietnamienne',
  actor: 'Geny',
  occurredAt: new Date(),
  source: 'chat-2026-05-15',
});

// Avec extraction structurée optionnelle (LLM-assisted)
await memory.remember({
  content: 'Greg habite à Saint-Maurice',
  extract: { entity: 'Greg', predicate: 'lives_in', value: 'Saint-Maurice' },
});

// ─── Lecture : recall() ───────────────────────────────────
// Recherche hybride (sémantique + filtres SQL)
const results = await memory.recall('Que sait-on de Geny ?', {
  limit: 10,
  threshold: 0.7,
  filter: { entity: 'Geny', status: 'active' },
});

// Requête SQL directe (échappatoire de puissance)
const rows = await memory.sql`
  SELECT * FROM v_active_facts
  WHERE entity_name = 'Geny'
  ORDER BY support_count DESC
`;

// ─── Mémoire structurée ───────────────────────────────────
const geny = await memory.entity('Geny');
const facts = await geny.facts();
const episodes = await geny.episodes({ since: '2026-01-01' });

// ─── Audit ────────────────────────────────────────────────
const fact = await memory.fact(factUuid);
const trace = await fact.provenance();  // chaîne complète de provenance
const versions = await fact.history();  // toutes les révisions

// ─── Mutation explicite ──────────────────────────────────
await memory.contradict(factA, factB, { resolution: 'a_wins' });
await memory.forget(factUuid, { reason: 'user-requested' });  // soft delete -> status = forgotten
await memory.purge(factUuid);  // hard delete + provenance trail conservée

// ─── Fork / Merge (vision v1.5) ──────────────────────────
const branch = await memory.fork('experimental-context');
await branch.remember(...);
await memory.merge(branch, { strategy: 'prefer-newer' });

// ─── Export / Import ─────────────────────────────────────
const buffer = await memory.export();  // Uint8Array (fichier .mnemo brut)
await Mnemo.import(buffer, './target.mnemo');

// ─── Fermeture propre ────────────────────────────────────
await memory.close();
```

### Contraintes API

- Toutes les méthodes sont **async** (compat browser/Node uniforme).
- Aucune méthode ne lance d'exception silencieuse — erreurs typées via `MnemoError`.
- Le SDK ne fait **aucun appel réseau** sauf vers le backend d'embeddings configuré.
- Pas de singleton global. Plusieurs instances doivent pouvoir coexister.
- Le SDK doit pouvoir être utilisé indépendamment, **sans** charger les autres modules `@giid/lain-*`.

---

## 5. CLI compagnon (`mnemo`)

```bash
# Installation
npm install -g mnemo

# Initialiser une nouvelle base
mnemo init ./greg.mnemo --agent=claude-code --embeddings=ollama

# Inspecter (résumé)
mnemo show ./greg.mnemo
# → 1,247 episodes / 89 entities / 312 facts / schema v1.0 / lain-family

# Lister les facts d'une entité
mnemo facts ./greg.mnemo --entity=Geny

# Recherche sémantique en CLI
mnemo recall ./greg.mnemo "préférences culinaires"

# Auditer un fact (voir sa chaîne de provenance)
mnemo audit ./greg.mnemo <fact-uuid>

# Lancer l'inspector web (UI locale)
mnemo inspect ./greg.mnemo
# → opens http://localhost:7777

# Export JSON pour analyse externe
mnemo export ./greg.mnemo --format=jsonl --out=./greg.jsonl

# Stats
mnemo stats ./greg.mnemo

# Fork / Merge (v1.5)
mnemo fork ./greg.mnemo --to=./greg-experimental.mnemo
mnemo merge ./greg.mnemo ./greg-experimental.mnemo

# Migration de schéma
mnemo migrate ./greg.mnemo --to=1.1.0

# Vérification d'intégrité
mnemo verify ./greg.mnemo
```

---

## 6. Memory Inspector (UI web)

Une SPA React lancée par `mnemo inspect`. Pas de build statique servi par le CLI — embarquée dans le binaire CLI.

### Écrans

1. **Dashboard** — chiffres clés, graphe d'activité temporelle (recharts), répartition par agent/entité
2. **Entities Browser** — table TanStack avec filtres, drill-down par entité
3. **Facts Explorer** — vue par fact avec sa provenance complète en timeline
4. **Episode Stream** — flux chronologique, recherche sémantique inline
5. **Contradictions** — liste des conflits détectés, UI de résolution
6. **SQL Console** — éditeur Monaco avec autocomplétion sur le schéma, requêtes read-only par défaut
7. **Audit Trail** — chaque modification listée, filtrable par agent/période

### Direction esthétique

Sobre, éditorial, fonctionnel. **Pas de purple-gradient AI slop.** Inspiration : Linear, Raycast, DBngin. Mode sombre par défaut, mode clair dispo. Typo : `Inter Display` pour titres OU `Fraunces` pour personnalité (à arbitrer en cours de design).

L'inspector doit visuellement signaler son appartenance à la famille Lain (footer discret "part of @giid/lain ecosystem", iconographie cohérente).

---

## 7. Milestones (8 semaines)

### 🏗️ Semaine 1-2 : Foundations
- [ ] Monorepo pnpm + turbo + Biome configurés
- [ ] `@giid/lain-mnemo` : ouverture/création de fichier `.mnemo`, schéma SQL appliqué, validation magic header
- [ ] Tests unitaires : ouvrir, écrire, lire, fermer
- [ ] CI GitHub Actions verte (Node 20/22 + Bun)
- [ ] README minimal + LICENSE
- [ ] Réservation du scope `@giid` sur npm (si pas déjà fait)

**Critère d'acceptation** : `pnpm test` passe sur 3 runtimes, on peut créer/ouvrir un `.mnemo` programmatiquement.

### 🧬 Semaine 3-4 : Embeddings + Recall
- [ ] `@giid/lain-mnemo-embeddings` : adapteur Ollama avec batching, retry, timeout
- [ ] Fonction SQL `cosine_sim` enregistrée dans sql.js et better-sqlite3
- [ ] `memory.remember()` + `memory.recall()` opérationnels
- [ ] Tests : 1000 épisodes, recall < 50ms p95
- [ ] Adapteur "mock embeddings" pour tests sans Ollama

**Critère d'acceptation** : recherche sémantique sur 10k épisodes en < 200ms en local.

### ⚙️ Semaine 5 : CLI
- [ ] `mnemo init|show|facts|recall|stats|export|verify`
- [ ] Bonne DX : couleurs, prompts interactifs, --json pour piping
- [ ] Tests E2E via execa
- [ ] Package `mnemo` publié sur npm (beta tag)

**Critère d'acceptation** : un nouvel utilisateur peut créer une base, l'alimenter et la requêter sans lire la doc.

### 🔍 Semaine 6-7 : Memory Inspector
- [ ] App React + Vite, embarquée dans le binaire CLI
- [ ] Tous les écrans cités en section 6
- [ ] Mode lecture-seule par défaut, écriture via toggle explicite
- [ ] Tests Playwright sur 3 navigateurs

**Critère d'acceptation** : on peut explorer un `.mnemo` de 100k lignes sans freeze.

### 🚀 Semaine 8 : Launch
- [ ] Site docs Astro Starlight déployé sur `mnemo.giid.fr` (canonique)
- [ ] `mnemo.dev` configuré en 301 redirect vers `mnemo.giid.fr` (préservation d'option)
- [ ] Playground en ligne (Vite + sql.js, démo no-install) sur `mnemo.giid.fr/playground`
- [ ] Post de lancement : "Why your AI's memory should be a file" + intro de la famille Lain
- [ ] Soumission HN + Reddit r/LocalLLaMA + r/programming
- [ ] Vidéo de démo (90 secondes max)
- [ ] Tag v1.0.0 sur GitHub
- [ ] Annonce sur LinkedIn (positionnement AI Agent Designer)

**Critère d'acceptation** : on peut intégrer Mnemo dans OpenClaw en < 30 minutes en suivant la doc.

---

## 8. Tests — exigences

- **Coverage minimum** : 80% sur `@giid/lain-mnemo`, 70% sur `@giid/lain-mnemo-client`
- **Tests multi-runtime** : matrice Node 20, Node 22, Bun latest, navigateur via Playwright
- **Tests de propriété** (fast-check) sur le schéma SQL : invariants de provenance, intégrité référentielle, idempotence de `remember()`
- **Tests d'intégration Ollama** : skippés en CI si Ollama indisponible, mais doivent passer en local
- **Benchmark suite** : `pnpm bench` pour mesurer remember/recall sur datasets de 1k, 10k, 100k, 1M

---

## 9. Sécurité

- **Pas d'eval, pas de Function constructor**, pas de require dynamique d'utilisateur.
- **Toutes les requêtes SQL** depuis l'API client sont préparées (jamais de string concat).
- **Le `memory.sql` template tag** valide qu'on a bien des `?` placeholders pour les valeurs dynamiques.
- **L'Inspector UI** est read-only par défaut. Les mutations passent par un toggle explicite + confirmation modale.
- **Embeddings** : aucun contenu n'est envoyé à un service externe sans configuration explicite (Ollama est local par défaut).
- **CLI** : `mnemo verify` détecte les fichiers corrompus, les schémas non-supportés, les UUIDs dupliqués.

---

## 10. Documentation à produire

- `README.md` racine — pitch + quickstart 5 minutes + mention Lain ecosystem
- `docs/` (Astro Starlight) :
  - Getting Started
  - **About Lain** — présentation de la famille `@giid/lain-*` et où Mnemo s'y inscrit
  - Core Concepts (épisodes vs facts vs entities)
  - Recipes (intégration Ollama, intégration OpenClaw, intégration Claude Code)
  - API Reference (généré depuis TSDoc via TypeDoc)
  - CLI Reference
  - Inspector Guide
  - Schema Reference (le SQL canonique commenté)
  - Migration Guide (depuis mem0, LangChain Memory, etc.)
  - Performance Benchmarks
- `CONTRIBUTING.md` — onboarding contributeurs
- `CHANGELOG.md` — Keep a Changelog format
- `SECURITY.md` — politique de divulgation

---

## 10.bis. Hébergement et domaines

### Stratégie de domaine

| Domaine | Rôle | Statut |
|---------|------|--------|
| **`mnemo.giid.fr`** | URL canonique, site officiel, docs, playground | À déployer (sous-domaine de giid.fr) |
| `mnemo.dev` | Domaine défensif, 301 redirect vers le canonique | À acheter pour préservation d'option |
| `lain.giid.fr` | Page hub de la famille `@giid/lain-*` | À créer en parallèle |

**Pourquoi `mnemo.giid.fr` plutôt que `mnemo.dev` ?**

1. **Renforce la marque GIID** au lieu de la diluer — chaque visiteur voit `giid.fr` dans l'URL.
2. **Cohérent avec l'écosystème Lain** — futurs sous-domaines `bus.giid.fr`, `agent.giid.fr`, etc.
3. **SEO consolidé** — chaque backlink vers Mnemo profite à l'autorité de domaine `giid.fr`.
4. **Crédibilité souveraineté** — un produit local-first sur un domaine `.fr` cohère le message.
5. **Zéro coût marginal** — pas de nouveau domaine à renouveler annuellement.

**Pourquoi acheter `mnemo.dev` quand même ?**

- Assurance contre le cybersquatting si Mnemo prend de l'ampleur.
- Option future de migration si Mnemo devient une entité commerciale séparée.
- ~12-15€/an, redirect 301 simple à configurer.

### Stack d'hébergement recommandée

| Composant | Hébergement |
|-----------|-------------|
| Site docs (Astro static) | **Coolify** sur infrastructure GIID (cohérent avec le reste de la stack) |
| Playground (Vite SPA) | **Coolify** sur infrastructure GIID, sous-chemin `/playground` |
| Documentation API | générée statiquement, servie depuis le même hôte |
| GitHub Pages | non utilisé (préserver Coolify comme single source) |

**SSL** : Let's Encrypt via Coolify (automatique).
**CDN** : à évaluer selon trafic post-launch (Cloudflare en option, gratuit).

### Liens canoniques dans le code

Partout dans le code, la documentation et les commits, utiliser **uniquement** :

- Site : `https://mnemo.giid.fr`
- Docs : `https://mnemo.giid.fr/docs`
- Playground : `https://mnemo.giid.fr/playground`
- Repo : `https://github.com/giid-fr/mnemo`

Le domaine `mnemo.dev` reste invisible côté utilisateur — il n'apparaît jamais dans le code ni la doc, seulement dans la config DNS et la doc interne d'infrastructure.

---

## 11. Anti-objectifs (ce que Mnemo n'est PAS)

| ❌ Pas | ✅ Est |
|--------|--------|
| Un vector store généraliste | Une mémoire structurée pour agents IA |
| Un service cloud | Un fichier local |
| Un remplacement de PostgreSQL | Un complément spécialisé |
| Une bibliothèque de RAG | Une couche de mémoire en-dessous du RAG |
| Un outil pour "se souvenir de tout" | Un outil pour **se souvenir intentionnellement et auditablement** |
| Limité à un seul agent | Pensé pour la mémoire multi-agent partagée |
| Un projet isolé | Le premier module de l'écosystème `@giid/lain-*` |

---

## 12. Métriques de succès (à 3 mois post-launch)

- ⭐ **500+ stars GitHub**
- 📦 **1000+ npm downloads/semaine** sur `@giid/lain-mnemo-client`
- 🧩 **3+ intégrations communautaires** (langchain, llamaindex, autres)
- 📝 **1 article HackerNews front page**
- 🔗 **OpenClaw + MyHeroes** utilisent Mnemo en interne (validation interne GIID)
- 🎯 **1 client GIID Enterprise** signe une presta basée sur Mnemo
- 🌱 **Réservation crédible du terrain Lain** : au moins un teaser ou roadmap publique pour `lain-bus` ou `lain-agent`

---

## 13. Notes pour Claude Code

Voir `CLAUDE.md` à la racine du repo pour les instructions opérationnelles détaillées (style de code, conventions de commit, comment lancer les tests, comment proposer des changements de schéma, etc.).

**Principe de base** : ce projet va dans l'histoire de GIID. C'est le premier module publié de la famille `@giid/lain-*` — il pose les conventions que tous les futurs modules suivront. Code soigné, commits atomiques, PRs propres, docs à jour à chaque feature. On n'est pas pressés, on est précis.

---

*Mnemo — la mémoire que tu possèdes vraiment.*
*Premier module de l'écosystème `@giid/lain-*` — Local AI Native.*
*GIID, 2026.*
