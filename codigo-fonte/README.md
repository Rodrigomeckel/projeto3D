# Studio Arch 3D

Software de arquitetura e design de interiores que roda no navegador: planta baixa 2D com medidas reais,
geração automática das paredes/pisos/portas/janelas em 3D, biblioteca de móveis, materiais, iluminação
com horário do dia, passeio virtual, calculadora de materiais e exportação (JSON, GLB, PNG, PDF).

## Como rodar

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # checagem de tipos + build de produção em dist/
npm run preview    # serve o build em http://localhost:4173
```

Requer Node 18+. Não depende de nenhum serviço externo (texturas, reflexos e miniaturas são gerados localmente).

## Estrutura (`src/`)

| Pasta | Conteúdo |
|---|---|
| `types.ts` | Modelo de dados do projeto (tudo em metros) |
| `store/` | Zustand: documento, histórico (desfazer/refazer), ações de edição, padrões |
| `floorplan/` | Editor de planta 2D em canvas (grade, snap, cotas, desenho, seleção) |
| `walls/` | Geometria 3D real das paredes com vãos recortados e rodapés |
| `scene/` | Cena React Three Fiber: arquitetura, portas/janelas, móveis, interação |
| `furniture/` | Catálogo, construtores paramétricos 3D, miniaturas, importação GLB/GLTF |
| `materials/` | Biblioteca de acabamentos e texturas procedurais |
| `lighting/` | Sol por horário, luz ambiente, reflexos locais |
| `camera/` | Órbita, vistas predefinidas e passeio virtual (WASD + mouse) |
| `projects/` | IndexedDB, migração/validação, recuperação, sessão |
| `export/` | JSON, GLB/GLTF, PNG, PDF da planta em escala |
| `calculator/` | Áreas, quantidades e custos estimados |
| `components/` | Interface: barra superior, painéis, modais |

## Como adicionar móveis

* **Pela interface:** aba Móveis → "Importar modelo .glb" (fica salvo no navegador).
* **No código:** adicione uma entrada em `src/furniture/catalog.ts` e, se precisar de um novo desenho,
  um construtor em `src/furniture/builders.ts`.

## Preparado para a nuvem (Supabase)

Cada projeto é um registro com `id`, `ownerId`, `remoteId`, `syncedAt` e `schema` versionado
(`projects/db.ts`, `projects/migrate.ts`). Basta adicionar autenticação e um adaptador que
envie/baixe esses registros.

## Atalhos

Tecle `?` dentro do programa.
